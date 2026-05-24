// Clube Adventure Bike & Trekking - Dynamic Helper Library
// Connects the static frontend templates to the Express/SQLite API endpoints.

$(document).ready(function() {
  const isSubPage = window.location.pathname.includes('/adm/') || window.location.pathname.includes('/usuario/') || window.location.pathname.includes('/pg-fotos/');
  const isArtigoPage = window.location.pathname.includes('/artigos/');
  
  let prefix = '';
  if (isSubPage) {
    prefix = '../';
  } else if (isArtigoPage) {
    prefix = '../';
  }

  // 1. Check Auth Status and Update Header
  $.get(prefix + 'api/auth/status', function(response) {
    if (response.loggedIn) {
      const user = response.user;
      const userPhoto = user.foto ? prefix + user.foto.substring(1) : (prefix + 'img/avatar.png');
      
      let headerHtml = '';
      if (user.is_admin === 1) {
        // Admin
        headerHtml = `
          <span style="color:#FFF; font-size:12px; margin-right:10px;">Olá Admin, <b>${user.apelido || user.nome}</b></span>
          <a href="${prefix}adm/index.html"><button class="button tiny secondary"><img src="${prefix}img/lock.png" alt="" width="12" height="12" style="margin-top:-3px;"> Painel Admin</button></a>
          <a href="#" id="btn-logout"><button class="button tiny alert" style="background-color: #f04124;"><img src="${prefix}img/login.png" alt="" width="12" height="12" style="margin-top:-3px; transform: scaleX(-1);"> Sair</button></a>
        `;
      } else {
        // Regular User
        headerHtml = `
          <span style="color:#FFF; font-size:12px; margin-right:10px;">Olá, <b>${user.apelido || user.nome}</b></span>
          <a href="${prefix}usuario/index.html"><button class="button tiny"><img src="${userPhoto}" alt="" width="12" height="12" style="margin-top:-3px; border-radius:50%; width:14px; height:14px; object-fit: cover;"> Minha Área</button></a>
          <a href="#" id="btn-logout"><button class="button tiny alert" style="background-color: #f04124;"><img src="${prefix}img/login.png" alt="" width="12" height="12" style="margin-top:-3px; transform: scaleX(-1);"> Sair</button></a>
        `;
      }
      
      // Update container
      $('div.login').html(headerHtml);
      
      // Bind Logout Button
      $('#btn-logout').on('click', function(e) {
        e.preventDefault();
        $.get(prefix + 'api/auth/logout', function() {
          window.location.href = prefix + 'index.html';
        });
      });
    }
  });

  // 2. Setup Login Form inside reveal modal
  const loginFormHtml = `
    <h5 id="modalTitle">Faça Login</h5>
    <div class="large-6 columns cadastro" style="border-right:1px solid #ccc">
      <form id="modal-login-form">
        <label>Nome, Apelido ou Email <small>requerido</small>
          <input type="text" name="nome" placeholder="Nome, Apelido ou Email" required />
        </label>
        <label>Senha <small>requerido</small>
          <input type="password" name="senha" placeholder="Senha" required />
        </label>
        <div id="login-error-msg" style="color: red; font-size: 11px; margin-bottom: 10px;"></div>
        <button type="submit" class="button tiny">Logar</button>
        <a href="${prefix}perdeu-senha.html" style="margin-left: 10px; font-size: 12px;">Esqueceu a Senha?</a>
      </form>
    </div>
    <div class="large-6 columns cadastro" align="center">
      <img src="${prefix}img/login-facebook.png" alt="" style="cursor: pointer; margin-bottom: 10px;">
      <img src="${prefix}img/login-g+.png" alt="" style="cursor: pointer;"><br><br>
      <p>ou</p>
    </div>
    <div class="cadastre"><a href="${prefix}cadastro.html">Cadastre-se</a></div>
    <a class="close-reveal-modal" aria-label="Close">&#215;</a>
  `;
  
  // Replace static modal content
  if ($('#myModal').length > 0) {
    $('#myModal').html(loginFormHtml);
    
    // Bind Form Submit
    $('#modal-login-form').on('submit', function(e) {
      e.preventDefault();
      const nome = $(this).find('input[name="nome"]').val();
      const senha = $(this).find('input[name="senha"]').val();
      
      $.ajax({
        url: prefix + 'api/auth/login',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ nome, senha }),
        success: function(response) {
          window.location.reload();
        },
        error: function(xhr) {
          const err = xhr.responseJSON ? xhr.responseJSON.error : 'Erro ao realizar login.';
          $('#login-error-msg').text(err);
        }
      });
    });
  }

  // 3. Dynamic Newsletter Signup in Footer
  $('.newslestter button, button.btn-news').on('click', function(e) {
    e.preventDefault();
    const container = $(this).closest('.newslestter');
    const nome = container.find('input[placeholder*="Nome"]').val();
    const email = container.find('input[type="email"]').val();

    if (!email) {
      alert('Por favor, informe seu e-mail.');
      return;
    }

    $.ajax({
      url: prefix + 'api/newsletter/subscribe',
      type: 'POST',
      contentType: 'application/json',
      data: JSON.stringify({ nome, email }),
      success: function(response) {
        alert(response.message || 'Inscrição realizada com sucesso!');
        container.find('input').val('');
      },
      error: function(xhr) {
        const err = xhr.responseJSON ? xhr.responseJSON.error : 'Erro ao se cadastrar.';
        alert(err);
      }
    });
  });

  // 4. Dynamic Birthdays Listing (if present)
  if ($('#aniversariantes').length > 0) {
    $.get(prefix + 'api/birthdays', function(birthdays) {
      let html = `
        <div>
          <h1>aniversariantes</h1>
          <img src="${prefix}img/titulo2.png" alt="">
        </div>
      `;
      
      let modalListHtml = '';

      if (birthdays.length === 0) {
        html += `<div style="font-size:12px; color:#F58534; margin-top:6px;">Nenhum aniversariante este mês.</div>`;
      } else {
        // Display up to 10 on the homepage
        birthdays.slice(0, 10).forEach(function(b) {
          html += `
            <div style="font-size:12px; color:#F58534; margin-top:3px;">
              <b>${b.dia}</b> - ${b.nome} ${b.apelido ? '(' + b.apelido + ')' : ''}
            </div>
          `;
        });
        
        // Build all for modal
        birthdays.forEach(function(b) {
          modalListHtml += `
            <div style="font-size:12px; color:#F58534; margin-top:6px; border-bottom:1px dashed #ccc; padding-bottom:3px;">
              <b>${b.dia}</b> - ${b.nome} ${b.apelido ? '(' + b.apelido + ')' : ''}
            </div>
          `;
        });
      }

      if (birthdays.length > 10) {
        html += `
          <a href="#abrirModalAniv" class="button tb" style="margin-top:20px;">Ver Mais</a>
          <div id="abrirModalAniv" class="modalDialog">
            <div>
              <a class="close" title="Fechar" href="#close">X</a>
              <div class="informe">
                <div>
                  <h1>aniversariantes do mês</h1>
                  <img src="${prefix}img/titulo.png" alt="">
                </div>
              </div>
              <div style="max-height: 250px; overflow-y: auto;">
                ${modalListHtml}
              </div>
            </div>
          </div>
        `;
      }

      $('#aniversariantes').find('.informe').html(html);
    });
  }
});
