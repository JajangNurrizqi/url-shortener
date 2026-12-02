import { MESSAGES } from './messages.js';

const UI_CONFIG = {
  login: {
    title: MESSAGES.auth.loginTitle,
    submitText: MESSAGES.auth.loginSubmit,
    submitClass: 'btn btn-solid theme-primary w-100',
    toggleText: MESSAGES.auth.loginToggleText,
    toggleLinkText: MESSAGES.auth.loginToggleLink,
    endpoint: '/api/login',
  },
  register: {
    title: MESSAGES.auth.registerTitle,
    submitText: MESSAGES.auth.registerSubmit,
    submitClass: 'btn btn-solid theme-success w-100',
    toggleText: MESSAGES.auth.registerToggleText,
    toggleLinkText: MESSAGES.auth.registerToggleLink,
    endpoint: '/api/register',
  },
};

let isLoginMode = true;

async function checkAlreadyLoggedIn() {
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin' });
    const data = await res.json();
    if (data.authenticated) {
      window.location.replace('/');
    }
  } catch {
    // Abaikan jika gagal memeriksa sesi
  }
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, data };
}

document.addEventListener('DOMContentLoaded', () => {
  checkAlreadyLoggedIn();

  const el = {
    form: document.getElementById('auth-form'),
    title: document.getElementById('form-title'),
    submitBtn: document.getElementById('submit-btn'),
    toggleText: document.getElementById('toggle-text'),
    toggleLink: document.getElementById('toggle-link'),
    messageBox: document.getElementById('message-box'),
    username: document.getElementById('username'),
    password: document.getElementById('password'),
  };

  const showMessage = (text, type = 'danger') => {
    el.messageBox.textContent = text;
    el.messageBox.className = `alert theme-${type} py-2 small`;
  };

  const hideMessage = () => {
    el.messageBox.textContent = '';
    el.messageBox.className = 'alert d-none py-2 small';
  };

  const updateFormMode = () => {
    const mode = isLoginMode ? UI_CONFIG.login : UI_CONFIG.register;
    el.title.textContent = mode.title;
    el.submitBtn.textContent = mode.submitText;
    el.submitBtn.className = mode.submitClass;
    el.toggleText.textContent = mode.toggleText;
    el.toggleLink.textContent = mode.toggleLinkText;
  };

  el.toggleLink.addEventListener('click', (e) => {
    e.preventDefault();
    isLoginMode = !isLoginMode;
    hideMessage();
    updateFormMode();
  });

  el.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideMessage();

    const mode = isLoginMode ? UI_CONFIG.login : UI_CONFIG.register;
    const payload = {
      username: el.username.value.trim(),
      password: el.password.value,
    };

    try {
      el.submitBtn.disabled = true;
      el.submitBtn.textContent = MESSAGES.common.processing;

      const { ok, data } = await postJson(mode.endpoint, payload);

      if (!ok) {
        showMessage(data.error || MESSAGES.auth.failDefault, 'danger');
        return;
      }

      if (isLoginMode) {
        window.location.replace('/');
      } else {
        showMessage(data.message || MESSAGES.auth.registerSuccessDefault, 'success');
        el.form.reset();
        setTimeout(() => el.toggleLink.click(), 1200);
      }
    } catch {
      showMessage(MESSAGES.auth.connectionError, 'danger');
    } finally {
      el.submitBtn.disabled = false;
      el.submitBtn.textContent = mode.submitText;
    }
  });
});

window.addEventListener('pageshow', checkAlreadyLoggedIn);
