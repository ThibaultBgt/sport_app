import { supabase } from './supabase.js';

// Afficher le bon formulaire
window.showTab = function (tab) {
  document
    .querySelectorAll('.tab')
    .forEach((t) => t.classList.remove('active'));
  document
    .querySelectorAll('.form-box')
    .forEach((f) => f.classList.add('hidden'));

  document.getElementById(tab).classList.remove('hidden');
  event.target.classList.add('active');
};

// Inscription
window.register = async function () {
  const username = document.getElementById('register-username').value;
  const email = document.getElementById('register-email').value;
  const password = document.getElementById('register-password').value;
  const message = document.getElementById('auth-message');

  if (!username || !email || !password) {
    message.textContent = 'Remplis tous les champs !';
    return;
  }

  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error) {
    message.textContent = error.message;
    return;
  }

  // Créer le profil du joueur
  await supabase.from('profiles').insert({
    id: data.user.id,
    username: username,
    level: 1,
    xp: 0,
    xp_to_next_level: 100,
    skill_points: 3,
    strength: 0,
    agility: 0,
    intelligence: 0,
    endurance: 0,
    day_streak: 0,
  });

  message.style.color = '#a855f7';
  message.textContent = '✅ Compte créé ! Vérifie ton email pour confirmer.';
};

// Connexion
window.login = async function () {
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const message = document.getElementById('auth-message');

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    message.textContent = 'Email ou mot de passe incorrect';
    return;
  }

  // Rediriger vers l'app
  window.location.href = 'app.html';
};

// Si déjà connecté → rediriger directement
supabase.auth.getSession().then(({ data: { session } }) => {
  if (session) window.location.href = 'app.html';
});
