let isLoginMode = true;

async function checkAlreadyLoggedIn() {
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin' });
    const data = await res.json();
    if (data.authenticated) {
      window.location.replace('/');
    }
  } catch {}
}


document.addEventListener('DOMContentLoaded', () => {
  checkAlreadyLoggedIn();

  const authForm = document.getElementById('auth-form');
  const formTitle = document.getElementById('form-title');
  const submitBtn = document.getElementById('submit-btn');
  const toggleText = document.getElementById('toggle-text');
  const toggleLink = document.getElementById('toggle-link');
  const messageBox = document.getElementById('message-box');

  function showMessage(text, type = 'danger') {
    messageBox.textContent = text;
    messageBox.className = 'alert theme-' + type + ' py-2 small';
  }

  function hideMessage() {
    messageBox.className = 'alert d-none py-2 small';
    messageBox.textContent = '';
  }

  toggleLink.addEventListener('click', (e) => {
    e.preventDefault();
    isLoginMode = !isLoginMode;
    hideMessage();

    if (isLoginMode) {
      formTitle.textContent = 'Login';
      submitBtn.textContent = 'Masuk';
      submitBtn.className = 'btn btn-solid theme-primary';
      toggleText.textContent = 'Belum punya akun?';
      toggleLink.textContent = 'Daftar di sini';
    } else {
      formTitle.textContent = 'Daftar Akun Baru';
      submitBtn.textContent = 'Daftar';
      submitBtn.className = 'btn btn-solid theme-success';
      toggleText.textContent = 'Sudah punya akun?';
      toggleLink.textContent = 'Login di sini';
    }
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideMessage();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const endpoint = isLoginMode ? '/api/login' : '/api/register';

    try {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Memproses...';

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();

      if (!response.ok) {
        showMessage(data.error || 'Terjadi kesalahan', 'danger');
        return;
      }

      if (isLoginMode) {
        window.location.replace('/');
      } else {
        showMessage(data.message, 'success');
        authForm.reset();
        setTimeout(() => toggleLink.click(), 1200);
      }
    } catch {
      showMessage('Gagal terhubung ke server', 'danger');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = isLoginMode ? 'Masuk' : 'Daftar';
    }
  });
});

window.addEventListener('pageshow', checkAlreadyLoggedIn);
