import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  AuthSessionResponse,
  BootstrapResponse,
  BusinessMode,
  ConnectionDriver,
  SystemOverviewResponse,
  UserRole,
} from './src/types/siva.ts';
import {
  testConnectionTarget,
  toPublicConnectionProfile,
} from './server/config/dbConfig.ts';
import {
  computePermissions,
  hashPassword,
  requireAuth,
  requireRoles,
  resolveTargetModule,
  signSessionToken,
  verifyEnvAdminPasscode,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/services/auth.ts';
import {
  addMonthsToMaputoDate,
  evaluateLicense,
  generateLicenseKey,
} from './server/services/license.ts';
import type { LicenseGenerateResponse } from './src/types/siva.ts';
import { loadStore, saveStore, toSafeUser } from './server/services/store.ts';
import { createCaixaRouter } from './server/routes/caixa.ts';
import { createGestorRouter } from './server/routes/gestor.ts';

dotenv.config();

const PORT = 3000;
const VALID_ROLES: UserRole[] = ['admin', 'dev', 'gestor', 'Caixa', 'Balconista'];

function requiresAdminSetup(): boolean {
  if (process.env.SIVA_ADMIN_PASSCODE?.trim()) {
    return false;
  }
  const store = loadStore();
  const hasClaimedAdmin = store.users.some(
    (u) => (u.role === 'admin' || u.role === 'dev') && Boolean(u.passwordHash) && u.active
  );
  return !hasClaimedAdmin;
}

function buildSessionResponse(
  user: ReturnType<typeof loadStore>['users'][number],
  rememberLong = false
): AuthSessionResponse {
  return {
    token: signSessionToken(user, rememberLong),
    user: toSafeUser(user),
    targetModule: resolveTargetModule(user.role),
    permissions: computePermissions(user.role),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Initialize store on boot
  loadStore();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'siva-erp-access' });
  });

  app.use('/api/caixa', createCaixaRouter());
  app.use('/api/gestor', createGestorRouter());

  // Public bootstrap: company branding, license status, whether first-run admin setup is needed
  app.get('/api/system/bootstrap', (_req, res) => {
    const store = loadStore();
    const license = evaluateLicense(store.licenseRaw);
    const payload: BootstrapResponse = {
      requiresAdminSetup: requiresAdminSetup(),
      envPasscodeConfigured: Boolean(process.env.SIVA_ADMIN_PASSCODE?.trim()),
      licenseGeneratorPasscodeConfigured: Boolean(store.licenseAdminPasscodeHash),
      empresa: store.empresa,
      license,
      connectionStatus: store.connection.lastTestStatus === 'error' ? 'degraded' : 'connected',
    };
    res.json(payload);
  });

  // One-time atomic first-run admin setup claim
  app.post('/api/auth/claim-admin', (req, res) => {
    if (!requiresAdminSetup()) {
      res.status(409).json({
        error: 'O acesso administrativo inicial já foi configurado. Use o formulário de login.',
      });
      return;
    }

    const { useremail, username, password } = req.body ?? {};
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'A senha inicial deve ter entre 6 e 128 caracteres.' });
      return;
    }

    const store = loadStore();
    let adminUser = store.users.find((u) => u.role === 'admin' || u.role === 'dev');
    if (!adminUser) {
      adminUser = {
        userid: 1,
        username: 'Administrador SiVA',
        useremail: 'admin',
        role: 'admin',
        passwordHash: null,
        active: true,
        lastLoginAt: null,
      };
      store.users.unshift(adminUser);
    }

    if (typeof useremail === 'string' && useremail.trim().length >= 2 && useremail.trim().length <= 100) {
      const candidateLogin = useremail.trim();
      const collision = store.users.some(
        (u) => u.userid !== adminUser!.userid && u.useremail === candidateLogin
      );
      if (!collision) {
        adminUser.useremail = candidateLogin;
      }
    }
    if (typeof username === 'string' && username.trim().length >= 2 && username.trim().length <= 100) {
      adminUser.username = username.trim();
    }

    adminUser.passwordHash = hashPassword(password);
    adminUser.lastLoginAt = new Date().toISOString();
    saveStore(store);

    const license = evaluateLicense(store.licenseRaw);
    if (!license.valid) {
      res.json({
        setupOnly: true,
        user: toSafeUser(adminUser),
        message: 'Credenciais de administrador definidas. Agora já pode gerar ou ativar a licença.',
      });
      return;
    }

    res.json(buildSessionResponse(adminUser, true));
  });

  // Login endpoint (mirrors login.php + licenca + estadoSistema check)
  app.post('/api/auth/login', (req, res) => {
    const { login, password, rememberMe } = req.body ?? {};
    if (typeof login !== 'string' || typeof password !== 'string' || !login.trim() || !password) {
      res.status(400).json({ error: 'Introduza o usuário e a senha.' });
      return;
    }

    const store = loadStore();
    if (store.empresa.estadoSistema !== 1) {
      res.status(503).json({
        error: 'O acesso na nuvem encontra-se desativado para esta instância (OUT OF CLOUD).',
      });
      return;
    }

    const license = evaluateLicense(store.licenseRaw);
    if (!license.valid) {
      res.status(403).json({
        error: 'Licença expirada ou inválida. Atualize a chave de licença antes de iniciar sessão.',
        code: 'LICENSE_EXPIRED',
      });
      return;
    }

    const trimmedLogin = login.trim();
    // Case-sensitive exact match like PHP BINARY query
    const matchedUser = store.users.find((u) => u.useremail === trimmedLogin);
    if (!matchedUser || !matchedUser.active) {
      res.status(401).json({ error: 'Nome de usuário e/ou senha incorretos.' });
      return;
    }

    const isEnvAdminMatch =
      (matchedUser.role === 'admin' || matchedUser.role === 'dev') &&
      verifyEnvAdminPasscode(password);
    const isPasswordMatch = verifyPassword(password, matchedUser.passwordHash);

    if (!isEnvAdminMatch && !isPasswordMatch) {
      if (!matchedUser.passwordHash && !process.env.SIVA_ADMIN_PASSCODE?.trim()) {
        res.status(401).json({
          error:
            'Esta conta ainda não tem senha definida. Peça ao administrador para configurar a senha no painel de utilizadores.',
        });
        return;
      }
      res.status(401).json({ error: 'Nome de usuário e/ou senha incorretos.' });
      return;
    }

    matchedUser.lastLoginAt = new Date().toISOString();
    saveStore(store);

    res.json(buildSessionResponse(matchedUser, Boolean(rememberMe)));
  });

  // Session verification endpoint (mirrors session.php)
  app.get('/api/auth/session', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      user: toSafeUser(user),
      targetModule: resolveTargetModule(user.role),
      permissions: computePermissions(user.role),
    });
  });

  // Change own password (mirrors changepassword.php)
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 6 ||
      newPassword.length > 128
    ) {
      res.status(400).json({
        error: 'Forneça a senha atual e uma nova senha com 6 a 128 caracteres.',
      });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.userid === req.authUser!.userid);
    if (!user) {
      res.status(404).json({ error: 'Utilizador não encontrado.' });
      return;
    }

    const validCurrent =
      verifyPassword(currentPassword, user.passwordHash) ||
      ((user.role === 'admin' || user.role === 'dev') && verifyEnvAdminPasscode(currentPassword));

    if (!validCurrent) {
      res.status(401).json({ error: 'A senha atual está incorreta.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    saveStore(store);
    res.json({ ok: true, message: 'Senha alterada com sucesso.' });
  });

  // Full system overview for authenticated users
  app.get('/api/system/overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const authUser = req.authUser!;
    const permissions = computePermissions(authUser.role);
    const isAdminOrDev = authUser.role === 'admin' || authUser.role === 'dev';

    const payload: SystemOverviewResponse = {
      empresa: store.empresa,
      connection: toPublicConnectionProfile(store.connection),
      license: evaluateLicense(store.licenseRaw),
      licenseGeneratorPasscodeConfigured: Boolean(store.licenseAdminPasscodeHash),
      tables: store.tables,
      users: isAdminOrDev
        ? store.users.map(toSafeUser)
        : [toSafeUser(authUser)],
      sqlSourcePresent: store.sqlSourcePresent,
      activeSessionUser: toSafeUser(authUser),
      permissions,
    };

    res.json(payload);
  });

  // Update database connection parameters (mirrors db_config.php / conexao.php)
  app.patch(
    '/api/system/connection',
    requireAuth,
    requireRoles(['admin', 'dev']),
    (req: AuthenticatedRequest, res) => {
      const { driver, primary, tdm } = req.body ?? {};
      const store = loadStore();

      const validDrivers: ConnectionDriver[] = ['local-sqlite-json', 'mysql', 'postgres'];
      if (typeof driver === 'string' && validDrivers.includes(driver as ConnectionDriver)) {
        store.connection.driver = driver as ConnectionDriver;
      }

      if (primary && typeof primary === 'object') {
        if (typeof primary.host === 'string' && primary.host.trim()) {
          store.connection.primaryHost = primary.host.trim().slice(0, 120);
        }
        if (typeof primary.port === 'number' && primary.port >= 1 && primary.port <= 65535) {
          store.connection.primaryPort = Math.floor(primary.port);
        }
        if (typeof primary.database === 'string' && primary.database.trim()) {
          store.connection.primaryDatabase = primary.database.trim().slice(0, 80);
        }
        if (typeof primary.user === 'string' && primary.user.trim()) {
          store.connection.primaryUser = primary.user.trim().slice(0, 80);
        }
      }

      if (tdm && typeof tdm === 'object') {
        if (typeof tdm.host === 'string' && tdm.host.trim()) {
          store.connection.tdmHost = tdm.host.trim().slice(0, 120);
        }
        if (typeof tdm.database === 'string' && tdm.database.trim()) {
          store.connection.tdmDatabase = tdm.database.trim().slice(0, 80);
        }
        if (typeof tdm.user === 'string' && tdm.user.trim()) {
          store.connection.tdmUser = tdm.user.trim().slice(0, 80);
        }
      }

      saveStore(store);
      res.json({ connection: toPublicConnectionProfile(store.connection) });
    }
  );

  // Test database connection
  app.post(
    '/api/system/connection/test',
    requireAuth,
    requireRoles(['admin', 'dev']),
    async (_req, res) => {
      const store = loadStore();
      const result = await testConnectionTarget(store.connection);
      store.connection.lastTestedAt = new Date().toISOString();
      store.connection.lastTestStatus = result.status;
      store.connection.lastTestLatencyMs = result.latencyMs;
      store.connection.lastTestMessage = result.message;
      saveStore(store);

      res.json({
        connection: toPublicConnectionProfile(store.connection),
        result,
      });
    }
  );

  // Update company & image config (mirrors empresa table + config_imagem.php)
  app.patch(
    '/api/system/company',
    requireAuth,
    requireRoles(['admin', 'dev']),
    (req: AuthenticatedRequest, res) => {
      const { nome, nuit, contacto, address, estadoSistema, businessMode, supportPhone, supportEmail } =
        req.body ?? {};
      const store = loadStore();

      if (typeof nome === 'string' && nome.trim()) {
        store.empresa.nome = nome.trim().slice(0, 60);
      }
      if (typeof nuit === 'string') {
        store.empresa.nuit = nuit.trim().slice(0, 30);
      }
      if (typeof contacto === 'string') {
        store.empresa.contacto = contacto.trim().slice(0, 40);
      }
      if (typeof address === 'string') {
        store.empresa.address = address.trim().slice(0, 120);
      }
      if (estadoSistema === 1 || estadoSistema === 2) {
        store.empresa.estadoSistema = estadoSistema;
      }
      if (businessMode === 1 || businessMode === 2 || businessMode === 3) {
        store.empresa.businessMode = businessMode as BusinessMode;
      }
      if (typeof supportPhone === 'string' && supportPhone.trim()) {
        store.empresa.supportPhone = supportPhone.trim().slice(0, 40);
      }
      if (typeof supportEmail === 'string' && supportEmail.trim()) {
        store.empresa.supportEmail = supportEmail.trim().slice(0, 80);
      }

      saveStore(store);
      res.json({ empresa: store.empresa });
    }
  );

  // Update / activate license (allowed for admin/dev, or unauthenticated recovery ONLY if currently expired)
  app.post('/api/system/license', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const currentLicense = evaluateLicense(store.licenseRaw);

    if (currentLicense.valid) {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Autenticação administrativa necessária para alterar uma licença ativa.' });
        return;
      }
      // Delegate auth validation manually
      requireAuth(req, res, () => {
        if (!req.authUser || (req.authUser.role !== 'admin' && req.authUser.role !== 'dev')) {
          res.status(403).json({ error: 'Apenas administradores podem atualizar a licença.' });
          return;
        }
        handleLicenseUpdate();
      });
      return;
    }

    handleLicenseUpdate();

    function handleLicenseUpdate() {
      const { licenseKey } = req.body ?? {};
      if (typeof licenseKey !== 'string' || !licenseKey.trim()) {
        res.status(400).json({ error: 'Introduza o código de licença no formato AAAA-MM-DD|hash.' });
        return;
      }

      const candidate = evaluateLicense(licenseKey.trim());
      if (!candidate.valid) {
        res.status(400).json({
          error: candidate.expired
            ? 'O código de licença já expirou ou tem formato de data inválido.'
            : 'Assinatura de licença inválida.',
        });
        return;
      }

      store.licenseRaw = licenseKey.trim();
      saveStore(store);
      res.json({ license: candidate });
    }
  });

  // Generate new license (mirrors gerar_licenca.php adjusted to system auth & SIVA_LICENSE_SECRET)
  app.post('/api/system/license/generate', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const currentLicense = evaluateLicense(store.licenseRaw);
    const { adminLogin, adminPassword, expirationDate, applyImmediately } = req.body ?? {};

    if (typeof adminPassword !== 'string' || !adminPassword) {
      res.status(400).json({ error: 'Introduza a senha de administrador para gerar a licença.' });
      return;
    }

    const trimmedLogin = typeof adminLogin === 'string' ? adminLogin.trim() : '';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      requireAuth(req, res, () => {
        const authUser = req.authUser;
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'dev')) {
          res.status(403).json({ error: 'Apenas administradores podem gerar licenças.' });
          return;
        }
        const lowerLogin = trimmedLogin.toLowerCase();
        const matchedNamedAdmin = trimmedLogin
          ? store.users.find(
              (u) =>
                (u.role === 'admin' || u.role === 'dev') &&
                u.active &&
                (u.useremail.toLowerCase() === lowerLogin || u.username.toLowerCase() === lowerLogin)
            )
          : undefined;
        const anyAdminMatch =
          !trimmedLogin &&
          store.users.some(
            (u) =>
              (u.role === 'admin' || u.role === 'dev') &&
              u.active &&
              verifyPassword(adminPassword, u.passwordHash)
          );
        const passwordValid =
          verifyPassword(adminPassword, store.licenseAdminPasscodeHash) ||
          verifyPassword(adminPassword, authUser.passwordHash) ||
          (matchedNamedAdmin ? verifyPassword(adminPassword, matchedNamedAdmin.passwordHash) : false) ||
          anyAdminMatch ||
          verifyEnvAdminPasscode(adminPassword);

        if (!passwordValid) {
          const hasAnyCredential =
            Boolean(authUser.passwordHash) ||
            Boolean(store.licenseAdminPasscodeHash) ||
            Boolean(process.env.SIVA_ADMIN_PASSCODE?.trim()) ||
            store.users.some((u) => (u.role === 'admin' || u.role === 'dev') && Boolean(u.passwordHash));
          res.status(401).json({
            error: hasAnyCredential
              ? 'Senha de administrador incorreta. Pode redefinir as credenciais no painel abaixo.'
              : 'Nenhuma senha administrativa foi definida ainda. Use "Redefinir Credenciais" abaixo.',
          });
          return;
        }
        executeGeneration();
      });
      return;
    }

    // Unauthenticated generation is ONLY allowed during license recovery (when current license is invalid)
    if (currentLicense.valid) {
      res.status(401).json({
        error: 'Autenticação administrativa necessária para gerar licenças com o sistema ativo.',
      });
      return;
    }

    let verifiedRecoveryAdmin =
      verifyPassword(adminPassword, store.licenseAdminPasscodeHash) ||
      verifyEnvAdminPasscode(adminPassword);

    if (!verifiedRecoveryAdmin) {
      if (trimmedLogin) {
        const lowerLogin = trimmedLogin.toLowerCase();
        const matchedAdmin = store.users.find(
          (u) =>
            (u.useremail.toLowerCase() === lowerLogin || u.username.toLowerCase() === lowerLogin) &&
            (u.role === 'admin' || u.role === 'dev') &&
            u.active
        );
        if (matchedAdmin) {
          verifiedRecoveryAdmin = verifyPassword(adminPassword, matchedAdmin.passwordHash);
        }
      } else {
        verifiedRecoveryAdmin = store.users.some(
          (u) =>
            (u.role === 'admin' || u.role === 'dev') &&
            u.active &&
            verifyPassword(adminPassword, u.passwordHash)
        );
      }
    }

    if (!verifiedRecoveryAdmin) {
      res.status(401).json({
        error:
          'Credenciais de administrador incorretas. Verifique o usuário ("admin") e a senha de administrador ou o SIVA_ADMIN_PASSCODE configurado nos Secrets.',
      });
      return;
    }

    executeGeneration();

    function executeGeneration() {
      const targetDate =
        typeof expirationDate === 'string' && expirationDate.trim()
          ? expirationDate.trim()
          : addMonthsToMaputoDate(1);

      try {
        const { licenseKey, info } = generateLicenseKey(targetDate);
        const shouldApply = Boolean(applyImmediately);

        if (shouldApply) {
          store.licenseRaw = licenseKey;
          saveStore(store);
        }

        const payload: LicenseGenerateResponse = {
          licenseKey,
          expirationDate: targetDate,
          applied: shouldApply,
          license: shouldApply ? evaluateLicense(store.licenseRaw) : info,
        };
        res.json(payload);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Não foi possível gerar a licença.',
        });
      }
    }
  });

  // Redefine administrator & license generator credentials (admin/dev only)
  app.post(
    '/api/system/license/credentials',
    requireAuth,
    requireRoles(['admin', 'dev']),
    (req: AuthenticatedRequest, res) => {
      const { mode, newAdminLogin, newPassword, clearGeneratorPasscode, targetUserId } = req.body ?? {};
      const store = loadStore();

      if (clearGeneratorPasscode === true) {
        store.licenseAdminPasscodeHash = null;
        saveStore(store);
        res.json({
          ok: true,
          licenseGeneratorPasscodeConfigured: false,
          message:
            'Senha exclusiva do gerador removida. O gerador passa a validar a senha da conta de administrador.',
        });
        return;
      }

      if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({
          error: 'A nova senha deve ter entre 6 e 128 caracteres.',
        });
        return;
      }

      const resolvedMode: 'both' | 'admin' | 'generator' =
        mode === 'admin' || mode === 'generator' || mode === 'both' ? mode : 'both';

      let updatedUser = req.authUser!;
      if (resolvedMode === 'admin' || resolvedMode === 'both') {
        const desiredId =
          typeof targetUserId === 'number' && Number.isInteger(targetUserId) && targetUserId > 0
            ? targetUserId
            : req.authUser!.userid;
        const target = store.users.find(
          (u) => u.userid === desiredId && (u.role === 'admin' || u.role === 'dev') && u.active
        );
        if (!target) {
          res.status(404).json({ error: 'Conta de administrador de destino não encontrada.' });
          return;
        }

        if (typeof newAdminLogin === 'string' && newAdminLogin.trim()) {
          const trimmedNewLogin = newAdminLogin.trim().slice(0, 100);
          if (trimmedNewLogin.length < 2) {
            res.status(400).json({ error: 'O usuário administrador deve ter pelo menos 2 caracteres.' });
            return;
          }
          const duplicate = store.users.some(
            (u) => u.userid !== target.userid && u.useremail === trimmedNewLogin
          );
          if (duplicate) {
            res.status(409).json({
              error: `O identificador "${trimmedNewLogin}" já está associado a outro utilizador.`,
            });
            return;
          }
          target.useremail = trimmedNewLogin;
        }

        target.passwordHash = hashPassword(newPassword);
        updatedUser = target;
      }

      if (resolvedMode === 'generator' || resolvedMode === 'both') {
        store.licenseAdminPasscodeHash = hashPassword(newPassword);
      }

      saveStore(store);

      res.json({
        ok: true,
        user: toSafeUser(updatedUser),
        licenseGeneratorPasscodeConfigured: Boolean(store.licenseAdminPasscodeHash),
        message:
          resolvedMode === 'generator'
            ? 'Senha do gerador de licenças redefinida com sucesso.'
            : resolvedMode === 'admin'
            ? `Credenciais de administrador (${updatedUser.useremail}) redefinidas com sucesso.`
            : `Credenciais do administrador (${updatedUser.useremail}) e do gerador de licenças redefinidas com sucesso.`,
      });
    }
  );

  // User management: create user (admin/dev only)
  app.post(
    '/api/system/users',
    requireAuth,
    requireRoles(['admin', 'dev']),
    (req: AuthenticatedRequest, res) => {
      const { username, useremail, role, password } = req.body ?? {};
      if (
        typeof username !== 'string' ||
        typeof useremail !== 'string' ||
        !username.trim() ||
        !useremail.trim() ||
        !VALID_ROLES.includes(role)
      ) {
        res.status(400).json({ error: 'Nome, usuário e perfil válido são obrigatórios.' });
        return;
      }

      const store = loadStore();
      const trimmedEmail = useremail.trim();
      if (store.users.some((u) => u.useremail === trimmedEmail)) {
        res.status(409).json({ error: 'Já existe um utilizador com este identificador de acesso.' });
        return;
      }

      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'A senha deve ter entre 6 e 128 caracteres.' });
        return;
      }

      const maxId = store.users.reduce((acc, u) => Math.max(acc, u.userid), 0);
      const newUser = {
        userid: maxId + 1,
        username: username.trim().slice(0, 100),
        useremail: trimmedEmail.slice(0, 100),
        role: role as UserRole,
        passwordHash: hashPassword(password),
        active: true,
        lastLoginAt: null,
      };

      store.users.push(newUser);
      saveStore(store);
      res.status(201).json({ user: toSafeUser(newUser) });
    }
  );

  // User management: update role, status, or reset password (admin/dev only)
  app.patch(
    '/api/system/users/:userid',
    requireAuth,
    requireRoles(['admin', 'dev']),
    (req: AuthenticatedRequest, res) => {
      const targetId = Number(req.params.userid);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ error: 'ID de utilizador inválido.' });
        return;
      }

      const store = loadStore();
      const target = store.users.find((u) => u.userid === targetId);
      if (!target) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }

      const { role, active, newPassword, username } = req.body ?? {};
      if (typeof username === 'string' && username.trim()) {
        target.username = username.trim().slice(0, 100);
      }
      if (typeof role === 'string' && VALID_ROLES.includes(role as UserRole)) {
        // Prevent locking out the last active admin
        if (
          target.userid === req.authUser!.userid &&
          role !== 'admin' &&
          role !== 'dev'
        ) {
          res.status(400).json({ error: 'Não pode remover o seu próprio perfil administrativo.' });
          return;
        }
        target.role = role as UserRole;
      }
      if (typeof active === 'boolean') {
        if (target.userid === req.authUser!.userid && !active) {
          res.status(400).json({ error: 'Não pode desativar a sua própria conta com sessão ativa.' });
          return;
        }
        target.active = active;
      }
      if (typeof newPassword === 'string' && newPassword.length > 0) {
        if (newPassword.length < 6 || newPassword.length > 128) {
          res.status(400).json({ error: 'A nova senha deve ter entre 6 e 128 caracteres.' });
          return;
        }
        target.passwordHash = hashPassword(newPassword);
      }

      saveStore(store);
      res.json({ user: toSafeUser(target) });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SiVA ERP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
