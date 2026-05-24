const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Detect if running in Vercel environment
const isVercel = process.env.VERCEL || process.env.NOW_REGION;

// Ensure directories exist
const uploadDir = isVercel ? path.join('/tmp', 'uploads') : path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Database setup
const dbPathInProject = path.join(__dirname, 'adventure.db');
const dbPath = isVercel ? path.join('/tmp', 'adventure.db') : dbPathInProject;

// Copy existing database to /tmp if running on Vercel to preserve seeded/default data
if (isVercel && !fs.existsSync(dbPath)) {
  try {
    if (fs.existsSync(dbPathInProject)) {
      fs.copyFileSync(dbPathInProject, dbPath);
      console.log('Database successfully copied to /tmp/adventure.db');
    } else {
      console.log('Original adventure.db not found in project, a new database will be created.');
    }
  } catch (err) {
    console.error('Error copying database to /tmp:', err);
  }
}

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error connecting to SQLite database:', err);
  } else {
    console.log('Connected to SQLite database at:', dbPath);
    initializeDatabase();
  }
});


// Configure middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
  secret: 'adventure-bike-trekking-key-2015',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 // 24 hours
  }
}));

// Serve uploads
app.use('/uploads', express.static(uploadDir));
// Serve static frontend
app.use(express.static(__dirname));

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|gif/;
    const mimetype = filetypes.test(file.mimetype);
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Apenas imagens são permitidas (jpeg, jpg, png, gif)'));
  }
});

// Database Initialization
function initializeDatabase() {
  db.serialize(() => {
    // Users Table
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      apelido TEXT,
      email TEXT UNIQUE NOT NULL,
      senha TEXT NOT NULL,
      data_nascimento TEXT,
      foto TEXT,
      permitir_ver_email INTEGER DEFAULT 0,
      receber_informacoes INTEGER DEFAULT 1,
      notificar_respostas INTEGER DEFAULT 1,
      is_admin INTEGER DEFAULT 0
    )`);

    // Informatives Table
    db.run(`CREATE TABLE IF NOT EXISTS informatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conteudo TEXT NOT NULL,
      cadastrado_por TEXT NOT NULL,
      data_cadastro TEXT NOT NULL
    )`);

    // Rides Table
    db.run(`CREATE TABLE IF NOT EXISTS rides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organizador_id INTEGER,
      organizador_nome TEXT,
      titulo TEXT NOT NULL,
      dificuldade TEXT NOT NULL,
      esforco TEXT NOT NULL,
      trajeto TEXT NOT NULL,
      saida TEXT NOT NULL,
      data_hora TEXT NOT NULL,
      telefone TEXT
    )`);

    // Ride Participants Table
    db.run(`CREATE TABLE IF NOT EXISTS ride_participants (
      ride_id INTEGER,
      user_id INTEGER,
      PRIMARY KEY (ride_id, user_id),
      FOREIGN KEY (ride_id) REFERENCES rides (id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )`);

    // Mural Messages Table
    db.run(`CREATE TABLE IF NOT EXISTS mural_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      nome TEXT NOT NULL,
      apelido TEXT,
      foto TEXT,
      mensagem TEXT NOT NULL,
      data_hora TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
    )`);

    // Photo Links Table
    db.run(`CREATE TABLE IF NOT EXISTS photo_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      link TEXT NOT NULL,
      cadastrado_por TEXT NOT NULL,
      data_cadastro TEXT NOT NULL
    )`);

    // Videos Table
    db.run(`CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      link TEXT NOT NULL,
      cadastrado_por TEXT NOT NULL,
      data_cadastro TEXT NOT NULL
    )`);

    // Events Table
    db.run(`CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      resumo TEXT,
      data TEXT NOT NULL,
      hora TEXT,
      vagas TEXT,
      imagem TEXT,
      cadastrado_por TEXT NOT NULL,
      data_cadastro TEXT NOT NULL
    )`);

    // Newsletter Table
    db.run(`CREATE TABLE IF NOT EXISTS newsletter (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT,
      email TEXT UNIQUE NOT NULL,
      data_cadastro TEXT NOT NULL
    )`);

    // Contact Form Table
    db.run(`CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL,
      assunto TEXT,
      mensagem TEXT NOT NULL,
      data_envio TEXT NOT NULL
    )`);

    seedDefaultData();
  });
}

// Seed Initial Data
function seedDefaultData() {
  db.get('SELECT COUNT(*) AS count FROM users', (err, row) => {
    if (err) return console.error(err);
    if (row.count === 0) {
      console.log('Seeding initial database data...');

      // 1. Seed Admin
      const adminPasswordHash = bcrypt.hashSync('admin123', 10);
      db.run(`INSERT INTO users (nome, apelido, email, senha, data_nascimento, foto, permitir_ver_email, receber_informacoes, is_admin)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ['Administrador Márcio', 'Márcio', 'admin@adventure.com', adminPasswordHash, '1980-05-12', '', 1, 1, 1]);

      // Seed standard members for birthday lists & integrantes page
      const standardPassword = bcrypt.hashSync('senha123', 10);
      
      // Get current month to seed a couple birthdays this month
      const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
      
      db.run(`INSERT INTO users (nome, apelido, email, senha, data_nascimento, foto, permitir_ver_email, receber_informacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Paulo César', 'Cesinha', 'paulo@gmail.com', standardPassword, `1985-${currentMonth}-08`, '', 1, 1]);
      db.run(`INSERT INTO users (nome, apelido, email, senha, data_nascimento, foto, permitir_ver_email, receber_informacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['José Arnaldo', 'Zé', 'ze@adventure.com', standardPassword, `1988-${currentMonth}-15`, '', 0, 1]);
      db.run(`INSERT INTO users (nome, apelido, email, senha, data_nascimento, foto, permitir_ver_email, receber_informacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Mário Silva', 'Mário', 'mario@hotmail.com', standardPassword, '1992-11-22', '', 1, 0]);
      db.run(`INSERT INTO users (nome, apelido, email, senha, data_nascimento, foto, permitir_ver_email, receber_informacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Bruno Carvalho', 'Brunão', 'bruno.oc@live.com', standardPassword, '1990-09-30', '', 1, 1]);

      // 2. Seed Informatives
      db.run(`INSERT INTO informatives (conteudo, cadastrado_por, data_cadastro) VALUES (?, ?, ?)`,
        ['É TERMINANTEMENTE PROIBIDO PARTICIPAR DE PASSEIOS SEM OS EQUIPAMENTOS DE SEGURANÇA, CAPACETE E LUVAS. EM CASO DE PASSEIO NOTURNO ACRESCENTE FAROL E SINALIZADOR TRASEIRO.', 'Márcio', '2026-05-15 12:00:00']);
      db.run(`INSERT INTO informatives (conteudo, cadastrado_por, data_cadastro) VALUES (?, ?, ?)`,
        ['PEDAL NOTURNO - Todas às 3ª e 5ª Feiras, Saida Praça das Quadras Ciclovia da Beira Rio - às 20:00 Horas - Trajetos variados de 25 a 45 km. PASSEIOS FINS DE SEMANA AOS SÁBADOS E DOMINGOS - Consulte WHATSAPP (24) 99298-0105 Márcio', 'Márcio', '2026-05-18 10:30:00']);
      db.run(`INSERT INTO informatives (conteudo, cadastrado_por, data_cadastro) VALUES (?, ?, ?)`,
        ['Quem vive só do PASSADO, tropeça no PRESENTE e não vê a passagem do FUTURO.', 'Márcio', '2026-05-20 08:45:00']);
      db.run(`INSERT INTO informatives (conteudo, cadastrado_por, data_cadastro) VALUES (?, ?, ?)`,
        ['Para participar dos passeios do clube, é obrigatório o preenchimento da ficha de inscrição. Ela serve para fins de fiscalização e para contatos em caso de acidente. A ficha deverá ser entregue no dia do evento para os organizadores.', 'Márcio', '2026-05-22 14:15:00']);

      // 3. Seed Pedal Legal Rides
      db.run(`INSERT INTO rides (organizador_id, organizador_nome, titulo, dificuldade, esforco, trajeto, saida, data_hora, telefone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [2, 'Cesinha', 'Volta Redonda x Barra Mansa', 'Baixo', 'Baixo', 'Ida VR x Amparo x Jacutinga x Bom Jardim x Capoeira x Grande Souza x São Domingos x Vargem do Brumado Tapera - Ibitipoca - Retorno Lima Duarte Cachoeira do Arco iris São Sebastião do Monte Verde Alto', 'Beira Rio (ponto de encontro perto das quadras)', '2026-06-06 06:00', '(24) 99999-9999']);
      db.run(`INSERT INTO rides (organizador_id, organizador_nome, titulo, dificuldade, esforco, trajeto, saida, data_hora, telefone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [3, 'Zé', 'Trilha Ecológica da Floresta', 'Médio', 'Alto', 'Subida da Serra das Flores, trilhas secundárias e retorno pela represa.', 'Praça de Esportes do Aterrado', '2026-06-14 07:30', '(24) 88888-8888']);

      // Seed participants
      db.run(`INSERT INTO ride_participants (ride_id, user_id) VALUES (1, 2)`);
      db.run(`INSERT INTO ride_participants (ride_id, user_id) VALUES (1, 3)`);
      db.run(`INSERT INTO ride_participants (ride_id, user_id) VALUES (2, 4)`);

      // 4. Seed Mural Messages
      db.run(`INSERT INTO mural_messages (user_id, nome, apelido, foto, mensagem, data_hora) VALUES (?, ?, ?, ?, ?, ?)`,
        [3, 'José Arnaldo', 'Zé', '', 'EM CASO DE CHUVA PEDAL CANCELADO. PEDAL CITY TOUR NOTURNO RANGÃO DO NOVE Saída: Praça Ciclovia Beira Rio - A T E N Ç Ã O - S A Í D A as 19:45 hs Nível de dificuldade: LEVE - Nível de esforço: MÉDIO Trajeto: Beira Rio - Ponte Alta - 249 - Mangueira - 9 de Abril - São Lucas - 207 - Bela Vista - Vila - Monte Castelo - Laranjal - Aterrado - Beira Rio - 30 KM Aproximado - Somente asfalto. Zap. 24-99298-0105. "Melhor chegar atrasado nesta vida do que antecipado na Outra". Porém quem quiser fazer trajeto, apenas me isento de responsabilidades. NÃO HÁ CARRO DE APOIO.', '2026-05-23 12:03:00']);
      db.run(`INSERT INTO mural_messages (user_id, nome, apelido, foto, mensagem, data_hora) VALUES (?, ?, ?, ?, ?, ?)`,
        [4, 'Mário Silva', 'Mário', '', 'Fala galera da bike! Confirmadíssimo o pedal das terças, quem vai? Trajeto leve mas com um visual show de bola.', '2026-05-23 14:10:00']);

      // 5. Seed Photo Links
      db.run(`INSERT INTO photo_links (titulo, link, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?)`,
        ['Passeio por Rialto', 'https://www.flickr.com/photos/clubeadventure/albums/72157659837429', 'Márcio', '2026-05-10']);
      db.run(`INSERT INTO photo_links (titulo, link, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?)`,
        ['Passeio por Amparo', 'https://www.flickr.com/photos/clubeadventure/albums/72157659837428', 'Márcio', '2026-05-11']);

      // 6. Seed Videos
      db.run(`INSERT INTO videos (titulo, link, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?)`,
        ['Largada do Audax 200km Rio das Ostras', 'https://www.youtube.com/embed/nNWTMOsQ10s', 'Márcio', '2026-05-01']);
      db.run(`INSERT INTO videos (titulo, link, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?)`,
        ['XIX TRILHA DA MEIA-NOITE', 'https://www.youtube.com/embed/NqIpKWmQ8BI', 'Márcio', '2026-05-02']);

      // 7. Seed Events
      db.run(`INSERT INTO events (titulo, resumo, data, hora, vagas, imagem, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Trilha da Meia Noite 2026', 'A tradicional trilha noturna com muita aventura, luzes e união do clube.', '2026-07-25', '21:30', '150', '/img/carrousel/cartaz.jpg', 'Márcio', '2026-05-20']);
      db.run(`INSERT INTO events (titulo, resumo, data, hora, vagas, imagem, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ['Desafio das Montanhas de Volta Redonda', 'Percurso de mountain bike desafiador com vistas espetaculares da região serrana.', '2026-08-16', '07:00', '100', '/img/carrousel/cartaz.jpg', 'Márcio', '2026-05-22']);
      
      console.log('Database seeded successfully!');
    }
  });
}

// Session Helpers Middleware
function requireUserLogin(req, res, next) {
  if (req.session && req.session.userId) {
    next();
  } else {
    res.status(401).json({ error: 'Você precisa fazer login para acessar este recurso.' });
  }
}

function requireAdminLogin(req, res, next) {
  if (req.session && req.session.userId && req.session.isAdmin) {
    next();
  } else {
    res.status(403).json({ error: 'Acesso restrito para administradores.' });
  }
}

// ==========================================
// API ENDPOINTS
// ==========================================

// --- 1. Autenticação & Usuários ---

// Register
app.post('/api/auth/register', upload.single('foto'), (req, res) => {
  const { nome, apelido, email, senha, data_nascimento, permitir_ver_email, receber_informacoes } = req.body;
  const fotoPath = req.file ? `/uploads/${req.file.filename}` : '';

  if (!nome || !email || !senha) {
    return res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios.' });
  }

  db.get('SELECT id FROM users WHERE email = ?', [email], (err, existingUser) => {
    if (err) return res.status(500).json({ error: 'Erro ao verificar e-mail cadastrado.' });
    if (existingUser) {
      return res.status(400).json({ error: 'E-mail já está sendo utilizado.' });
    }

    const passwordHash = bcrypt.hashSync(senha, 10);
    const showEmail = permitir_ver_email === 'on' || permitir_ver_email === '1' || permitir_ver_email === 1 ? 1 : 0;
    const recvInfo = receber_informacoes === 'on' || receber_informacoes === '1' || receber_informacoes === 1 ? 1 : 0;

    db.run(`INSERT INTO users (nome, apelido, email, senha, data_nascimento, foto, permitir_ver_email, receber_informacoes, is_admin)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nome, apelido || '', email, passwordHash, data_nascimento || '', fotoPath, showEmail, recvInfo, 0],
      function (err2) {
        if (err2) {
          return res.status(500).json({ error: 'Erro ao salvar novo cadastro de integrante.' });
        }
        res.status(201).json({ success: true, message: 'Cadastro realizado com sucesso!' });
      }
    );
  });
});

// Login
app.post('/api/auth/login', (req, res) => {
  const { nome, senha } = req.body; // Can be name, nickname or email

  if (!nome || !senha) {
    return res.status(400).json({ error: 'Nome/Apelido/Email e Senha são requeridos.' });
  }

  db.get('SELECT * FROM users WHERE email = ? OR nome = ? OR apelido = ?', [nome, nome, nome], (err, user) => {
    if (err) return res.status(500).json({ error: 'Erro ao autenticar.' });
    if (!user) {
      return res.status(401).json({ error: 'Usuário não encontrado.' });
    }

    if (!bcrypt.compareSync(senha, user.senha)) {
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    // Set Session
    req.session.userId = user.id;
    req.session.userName = user.nome;
    req.session.userNickname = user.apelido || user.nome;
    req.session.userPhoto = user.foto;
    req.session.isAdmin = user.is_admin;

    res.json({
      success: true,
      user: {
        id: user.id,
        nome: user.nome,
        apelido: user.apelido,
        email: user.email,
        foto: user.foto,
        is_admin: user.is_admin
      }
    });
  });
});

// Admin Login Specific
app.post('/api/admin/login', (req, res) => {
  const { nome, senha } = req.body;

  if (!nome || !senha) {
    return res.status(400).json({ error: 'Nome/Email e Senha são requeridos.' });
  }

  db.get('SELECT * FROM users WHERE (email = ? OR nome = ? OR apelido = ?) AND is_admin = 1', [nome, nome, nome], (err, admin) => {
    if (err) return res.status(500).json({ error: 'Erro ao autenticar.' });
    if (!admin) {
      return res.status(401).json({ error: 'Administrador não cadastrado ou sem permissões.' });
    }

    if (!bcrypt.compareSync(senha, admin.senha)) {
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    req.session.userId = admin.id;
    req.session.userName = admin.nome;
    req.session.userNickname = admin.apelido || admin.nome;
    req.session.userPhoto = admin.foto;
    req.session.isAdmin = 1;

    res.json({
      success: true,
      admin: {
        id: admin.id,
        nome: admin.nome,
        apelido: admin.apelido,
        email: admin.email
      }
    });
  });
});

// Logout
app.get('/api/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'Erro ao efetuar logout.' });
    res.clearCookie('connect.sid');
    res.json({ success: true, message: 'Logout realizado com sucesso.' });
  });
});

// Get Check Auth Status
app.get('/api/auth/status', (req, res) => {
  if (req.session && req.session.userId) {
    res.json({
      loggedIn: true,
      user: {
        id: req.session.userId,
        nome: req.session.userName,
        apelido: req.session.userNickname,
        foto: req.session.userPhoto,
        is_admin: req.session.isAdmin
      }
    });
  } else {
    res.json({ loggedIn: false });
  }
});

// Get Profile Details
app.get('/api/users/profile', requireUserLogin, (req, res) => {
  db.get('SELECT id, nome, apelido, email, data_nascimento, foto, permitir_ver_email, receber_informacoes, notificar_respostas FROM users WHERE id = ?', 
    [req.session.userId], (err, user) => {
      if (err) return res.status(500).json({ error: 'Erro ao buscar dados do perfil.' });
      res.json(user);
    }
  );
});

// Update Profile Details
app.put('/api/users/profile', requireUserLogin, (req, res) => {
  const { nome, apelido, email, permitir_ver_email, receber_informacoes, notificar_respostas } = req.body;

  if (!nome || !email) {
    return res.status(400).json({ error: 'Nome e E-mail são obrigatórios.' });
  }

  const showEmail = permitir_ver_email ? 1 : 0;
  const recvInfo = receber_informacoes ? 1 : 0;
  const notify = notificar_respostas ? 1 : 0;

  db.run(`UPDATE users SET nome = ?, apelido = ?, email = ?, permitir_ver_email = ?, receber_informacoes = ?, notificar_respostas = ?
          WHERE id = ?`,
    [nome, apelido || '', email, showEmail, recvInfo, notify, req.session.userId],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao atualizar informações cadastrais.' });
      
      req.session.userName = nome;
      req.session.userNickname = apelido || nome;
      
      res.json({ success: true, message: 'Perfil atualizado com sucesso!' });
    }
  );
});

// Update Password
app.put('/api/users/password', requireUserLogin, (req, res) => {
  const { senha_atual, nova_senha } = req.body;

  if (!senha_atual || !nova_senha) {
    return res.status(400).json({ error: 'Senha atual e nova senha são requeridas.' });
  }

  db.get('SELECT senha FROM users WHERE id = ?', [req.session.userId], (err, user) => {
    if (err || !user) return res.status(500).json({ error: 'Erro ao localizar usuário.' });

    if (!bcrypt.compareSync(senha_atual, user.senha)) {
      return res.status(400).json({ error: 'Senha atual informada está incorreta.' });
    }

    const newHash = bcrypt.hashSync(nova_senha, 10);
    db.run('UPDATE users SET senha = ? WHERE id = ?', [newHash, req.session.userId], (err2) => {
      if (err2) return res.status(500).json({ error: 'Erro ao alterar a senha no banco.' });
      res.json({ success: true, message: 'Senha atualizada com sucesso!' });
    });
  });
});

// Update Avatar
app.post('/api/users/avatar', requireUserLogin, upload.single('foto'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhuma foto foi enviada.' });
  }

  const fotoPath = `/uploads/${req.file.filename}`;
  db.run('UPDATE users SET foto = ? WHERE id = ?', [fotoPath, req.session.userId], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao atualizar foto de perfil.' });
    
    req.session.userPhoto = fotoPath;
    res.json({ success: true, foto: fotoPath, message: 'Foto do perfil atualizada com sucesso!' });
  });
});

// List Integrantes (Public)
app.get('/api/users', (req, res) => {
  const search = req.query.search || '';
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 9;
  const offset = (page - 1) * limit;

  const searchQuery = `%${search}%`;

  db.get('SELECT COUNT(*) AS count FROM users WHERE (nome LIKE ? OR apelido LIKE ?) AND is_admin = 0', 
    [searchQuery, searchQuery], (err, row) => {
      if (err) return res.status(500).json({ error: 'Erro ao buscar integrantes.' });

      const totalItems = row.count;
      const totalPages = Math.ceil(totalItems / limit);

      db.all(`SELECT nome, apelido, email, data_nascimento, foto, permitir_ver_email 
              FROM users 
              WHERE (nome LIKE ? OR apelido LIKE ?) AND is_admin = 0 
              ORDER BY nome ASC 
              LIMIT ? OFFSET ?`,
        [searchQuery, searchQuery, limit, offset], (err2, users) => {
          if (err2) return res.status(500).json({ error: 'Erro ao listar integrantes.' });

          // Mask emails if not permitted
          const sanitizedUsers = users.map(u => {
            return {
              nome: u.nome,
              apelido: u.apelido,
              data_nascimento: u.data_nascimento,
              foto: u.foto,
              email: u.permitir_ver_email === 1 ? u.email : 'Oculto (Privado)'
            };
          });

          res.json({
            users: sanitizedUsers,
            page,
            totalPages,
            totalItems
          });
        }
      );
    }
  );
});

// List Aniversariantes do Mês (Public)
app.get('/api/birthdays', (req, res) => {
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  
  db.all(`SELECT nome, apelido, data_nascimento FROM users 
          WHERE strftime('%m', data_nascimento) = ? 
          ORDER BY strftime('%d', data_nascimento) ASC`, 
    [currentMonth], (err, birthdays) => {
      if (err) return res.status(500).json({ error: 'Erro ao buscar aniversariantes.' });

      const mapped = birthdays.map(b => {
        const day = b.data_nascimento ? b.data_nascimento.split('-')[2] : '00';
        return {
          dia: day,
          nome: b.nome,
          apelido: b.apelido || ''
        };
      });

      res.json(mapped);
    }
  );
});


// --- 2. Mural de Mensagens ---

// Get Mural Messages
app.get('/api/messages', (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const offset = (page - 1) * limit;

  db.get('SELECT COUNT(*) AS count FROM mural_messages', (err, row) => {
    if (err) return res.status(500).json({ error: 'Erro no mural.' });

    const totalItems = row.count;
    const totalPages = Math.ceil(totalItems / limit);

    db.all(`SELECT m.*, u.foto as user_foto 
            FROM mural_messages m 
            LEFT JOIN users u ON m.user_id = u.id 
            ORDER BY m.id DESC 
            LIMIT ? OFFSET ?`,
      [limit, offset], (err2, messages) => {
        if (err2) return res.status(500).json({ error: 'Erro ao carregar mensagens.' });
        res.json({
          messages,
          page,
          totalPages,
          totalItems
        });
      }
    );
  });
});

// Post Mural Message
app.post('/api/messages', requireUserLogin, (req, res) => {
  const { mensagem } = req.body;
  if (!mensagem) {
    return res.status(400).json({ error: 'A mensagem não pode estar vazia.' });
  }

  const userNickname = req.session.userNickname;
  const userName = req.session.userName;
  const userPhoto = req.session.userPhoto || '';
  
  const formatDate = (date) => {
    const pad = (num) => String(num).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };
  const now = formatDate(new Date());

  db.run(`INSERT INTO mural_messages (user_id, nome, apelido, foto, mensagem, data_hora)
          VALUES (?, ?, ?, ?, ?, ?)`,
    [req.session.userId, userName, userNickname, userPhoto, mensagem, now],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao salvar mensagem no mural.' });
      res.json({ success: true, message: 'Mensagem postada com sucesso!' });
    }
  );
});

// Delete Mural Message (Admin)
app.delete('/api/admin/messages/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM mural_messages WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir mensagem.' });
    res.json({ success: true, message: 'Mensagem excluída com sucesso.' });
  });
});


// --- 3. Pedal Legal / Passeios ---

// Get Rides
app.get('/api/rides', (req, res) => {
  db.all('SELECT * FROM rides ORDER BY id DESC', (err, rides) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar passeios.' });

    // Fetch participants for each ride
    db.all(`SELECT rp.ride_id, u.id as user_id, u.nome, u.apelido 
            FROM ride_participants rp 
            JOIN users u ON rp.user_id = u.id`, (err2, participants) => {
      if (err2) return res.status(500).json({ error: 'Erro ao buscar participantes.' });

      const ridesWithParticipants = rides.map(ride => {
        const parts = participants.filter(p => p.ride_id === ride.id).map(p => ({
          id: p.user_id,
          nome: p.nome,
          apelido: p.apelido || ''
        }));
        return {
          ...ride,
          participantes: parts
        };
      });

      res.json(ridesWithParticipants);
    });
  });
});

// Create Ride (Admin)
app.post('/api/rides', requireAdminLogin, (req, res) => {
  const { titulo, dificuldade, esforco, trajeto, saida, data, hora, telefone } = req.body;

  if (!titulo || !dificuldade || !esforco || !trajeto || !saida || !data || !hora) {
    return res.status(400).json({ error: 'Preencha todos os campos obrigatórios.' });
  }

  const dataHora = `${data} as ${hora}`;

  db.run(`INSERT INTO rides (organizador_id, organizador_nome, titulo, dificuldade, esforco, trajeto, saida, data_hora, telefone)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.session.userId, req.session.userNickname, titulo, dificuldade, esforco, trajeto, saida, dataHora, telefone || ''],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao criar passeio.' });
      res.status(201).json({ success: true, message: 'Passeio do Pedal Legal criado com sucesso!' });
    }
  );
});

// Delete Ride (Admin)
app.delete('/api/rides/:id', requireAdminLogin, (req, res) => {
  db.serialize(() => {
    db.run('DELETE FROM ride_participants WHERE ride_id = ?', [req.params.id]);
    db.run('DELETE FROM rides WHERE id = ?', [req.params.id], function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao excluir passeio.' });
      res.json({ success: true, message: 'Passeio excluído com sucesso.' });
    });
  });
});

// Join/Leave Ride
app.post('/api/rides/:id/join', requireUserLogin, (req, res) => {
  const rideId = req.params.id;
  const userId = req.session.userId;

  db.get('SELECT * FROM ride_participants WHERE ride_id = ? AND user_id = ?', [rideId, userId], (err, row) => {
    if (err) return res.status(500).json({ error: 'Erro ao processar participação.' });

    if (row) {
      // Already participating, leave
      db.run('DELETE FROM ride_participants WHERE ride_id = ? AND user_id = ?', [rideId, userId], (err2) => {
        if (err2) return res.status(500).json({ error: 'Erro ao sair do passeio.' });
        res.json({ success: true, participating: false, message: 'Você saiu deste passeio.' });
      });
    } else {
      // Join
      db.run('INSERT INTO ride_participants (ride_id, user_id) VALUES (?, ?)', [rideId, userId], (err2) => {
        if (err2) return res.status(500).json({ error: 'Erro ao entrar no passeio.' });
        res.json({ success: true, participating: true, message: 'Você foi adicionado à lista de participantes!' });
      });
    }
  });
});


// --- 4. Informativos ---

// Get Informatives
app.get('/api/informatives', (req, res) => {
  db.all('SELECT * FROM informatives ORDER BY id DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar informativos.' });
    res.json(rows);
  });
});

// Create Informative (Admin)
app.post('/api/informatives', requireAdminLogin, (req, res) => {
  const { conteudo } = req.body;
  if (!conteudo) {
    return res.status(400).json({ error: 'O conteúdo não pode estar em branco.' });
  }

  const formatDateTime = (date) => {
    const pad = (num) => String(num).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  };
  const nowStr = formatDateTime(new Date());

  db.run('INSERT INTO informatives (conteudo, cadastrado_por, data_cadastro) VALUES (?, ?, ?)',
    [conteudo, req.session.userNickname, nowStr],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao cadastrar informativo.' });
      res.json({ success: true, message: 'Informativo cadastrado com sucesso!' });
    }
  );
});

// Delete Informative (Admin)
app.delete('/api/informatives/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM informatives WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir informativo.' });
    res.json({ success: true, message: 'Informativo excluído.' });
  });
});


// --- 5. Links de Fotos ---

// Get Photo Links
app.get('/api/photos', (req, res) => {
  db.all('SELECT * FROM photo_links ORDER BY id DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar links.' });
    res.json(rows);
  });
});

// Create Photo Link (Admin)
app.post('/api/photos', requireAdminLogin, (req, res) => {
  const { link, titulo, data } = req.body;

  if (!link || !titulo) {
    return res.status(400).json({ error: 'Título e link são obrigatórios.' });
  }

  const formattedDate = data ? data.split('-').reverse().join('/') : new Date().toLocaleDateString('pt-BR');

  db.run('INSERT INTO photo_links (titulo, link, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?)',
    [titulo, link, req.session.userNickname, formattedDate],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao criar álbum de fotos.' });
      res.json({ success: true, message: 'Fotos em links cadastradas com sucesso!' });
    }
  );
});

// Delete Photo Link (Admin)
app.delete('/api/photos/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM photo_links WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir álbum.' });
    res.json({ success: true, message: 'Álbum de fotos excluído.' });
  });
});


// --- 6. Vídeos ---

// Get Videos
app.get('/api/videos', (req, res) => {
  db.all('SELECT * FROM videos ORDER BY id DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao carregar vídeos.' });
    res.json(rows);
  });
});

// Create Video Link (Admin)
app.post('/api/videos', requireAdminLogin, (req, res) => {
  const { link, titulo } = req.body;

  if (!link || !titulo) {
    return res.status(400).json({ error: 'Título e link são obrigatórios.' });
  }

  // Convert standard watch links to embed links if necessary
  let embedUrl = link;
  if (link.includes('youtube.com/watch?v=')) {
    const videoId = link.split('v=')[1].split('&')[0];
    embedUrl = `https://www.youtube.com/embed/${videoId}`;
  } else if (link.includes('youtu.be/')) {
    const videoId = link.split('youtu.be/')[1].split('?')[0];
    embedUrl = `https://www.youtube.com/embed/${videoId}`;
  }

  const todayStr = new Date().toLocaleDateString('pt-BR');

  db.run('INSERT INTO videos (titulo, link, cadastrado_por, data_cadastro) VALUES (?, ?, ?, ?)',
    [titulo, embedUrl, req.session.userNickname, todayStr],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao cadastrar vídeo.' });
      res.json({ success: true, message: 'Vídeo cadastrado com sucesso!' });
    }
  );
});

// Delete Video (Admin)
app.delete('/api/videos/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM videos WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir vídeo.' });
    res.json({ success: true, message: 'Vídeo excluído.' });
  });
});


// --- 7. Eventos Principais ---

// Get Events
app.get('/api/events', (req, res) => {
  db.all('SELECT * FROM events ORDER BY data ASC', (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar eventos.' });
    res.json(rows);
  });
});

// Create Event (Admin)
app.post('/api/events', requireAdminLogin, upload.single('imagem'), (req, res) => {
  const { titulo, resumo, data, hora, vagas } = req.body;
  const imagePath = req.file ? `/uploads/${req.file.filename}` : '/img/carrousel/cartaz.jpg';

  if (!titulo || !data) {
    return res.status(400).json({ error: 'Título e data do evento são obrigatórios.' });
  }

  const todayStr = new Date().toLocaleDateString('pt-BR');

  db.run(`INSERT INTO events (titulo, resumo, data, hora, vagas, imagem, cadastrado_por, data_cadastro)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [titulo, resumo || '', data, hora || '', vagas || '', imagePath, req.session.userNickname, todayStr],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao cadastrar evento.' });
      res.json({ success: true, message: 'Evento principal cadastrado com sucesso!' });
    }
  );
});

// Delete Event (Admin)
app.delete('/api/events/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM events WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir evento.' });
    res.json({ success: true, message: 'Evento excluído.' });
  });
});


// --- 8. Newsletter & Contatos ---

// Subscribe Newsletter
app.post('/api/newsletter/subscribe', (req, res) => {
  const { nome, email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'O e-mail é obrigatório.' });
  }

  const todayStr = new Date().toLocaleDateString('pt-BR');

  db.run('INSERT INTO newsletter (nome, email, data_cadastro) VALUES (?, ?, ?)',
    [nome || '', email, todayStr],
    function (err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(400).json({ error: 'Este e-mail já está cadastrado em nossa newsletter.' });
        }
        return res.status(500).json({ error: 'Erro ao se inscrever na newsletter.' });
      }
      res.json({ success: true, message: 'Inscrição na newsletter realizada com sucesso!' });
    }
  );
});

// Get Newsletter Subscribers (Admin)
app.get('/api/admin/newsletter', requireAdminLogin, (req, res) => {
  const search = req.query.search || '';
  const searchQuery = `%${search}%`;

  db.all('SELECT * FROM newsletter WHERE nome LIKE ? OR email LIKE ? ORDER BY id DESC', 
    [searchQuery, searchQuery], (err, rows) => {
      if (err) return res.status(500).json({ error: 'Erro ao buscar e-mails.' });
      res.json(rows);
    }
  );
});

// Delete Newsletter Subscriber (Admin)
app.delete('/api/admin/newsletter/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM newsletter WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao remover inscrição.' });
    res.json({ success: true, message: 'Assinante removido com sucesso.' });
  });
});

// Post Contact Message
app.post('/api/contacts', (req, res) => {
  const { nome, email, assunto, mensagem } = req.body;

  if (!nome || !email || !mensagem) {
    return res.status(400).json({ error: 'Nome, e-mail e mensagem são obrigatórios.' });
  }

  const now = new Date().toLocaleString('pt-BR');

  db.run('INSERT INTO contacts (nome, email, assunto, mensagem, data_envio) VALUES (?, ?, ?, ?, ?)',
    [nome, email, assunto || 'Sem Assunto', mensagem, now],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao salvar mensagem de contato.' });
      res.json({ success: true, message: 'Mensagem enviada com sucesso! Entraremos em contato em breve.' });
    }
  );
});

// Get Contacts (Admin)
app.get('/api/admin/contacts', requireAdminLogin, (req, res) => {
  db.all('SELECT * FROM contacts ORDER BY id DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao carregar mensagens.' });
    res.json(rows);
  });
});

// Delete Contact (Admin)
app.delete('/api/admin/contacts/:id', requireAdminLogin, (req, res) => {
  db.run('DELETE FROM contacts WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir mensagem.' });
    res.json({ success: true, message: 'Registro de contato excluído.' });
  });
});

// --- 9. Estatísticas Administrativas (Admin Dashboard) ---
app.get('/api/admin/stats', requireAdminLogin, (req, res) => {
  const stats = {};
  
  db.get('SELECT COUNT(*) AS count FROM users WHERE is_admin = 0', (err, r1) => {
    stats.membros = r1 ? r1.count : 0;
    
    db.get('SELECT COUNT(*) AS count FROM rides', (err, r2) => {
      stats.passeios = r2 ? r2.count : 0;
      
      db.get('SELECT COUNT(*) AS count FROM mural_messages', (err, r3) => {
        stats.mensagens = r3 ? r3.count : 0;
        
        db.get('SELECT COUNT(*) AS count FROM newsletter', (err, r4) => {
          stats.newsletter = r4 ? r4.count : 0;
          
          db.get('SELECT COUNT(*) AS count FROM contacts', (err, r5) => {
            stats.contatos = r5 ? r5.count : 0;
            res.json(stats);
          });
        });
      });
    });
  });
});

// Start Server (only if not imported as a module, or when running locally)
if (require.main === module || !isVercel) {
  app.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`Clube Adventure Backend running on port ${PORT}`);
    console.log(`Access the website: http://localhost:${PORT}`);
    console.log(`===================================================`);
  });
}

// Export app for Vercel Serverless Functions
module.exports = app;
