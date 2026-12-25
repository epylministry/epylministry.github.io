// EPYL: menú en celular, próximo programa, filtros de la agenda y videos que cargan solo al tocarlos.
(function () {
  var hoy = new Date().toISOString().slice(0, 10);

  var boton = document.querySelector('.top__menu'), nav = document.getElementById('nav');
  if (boton) {
    boton.addEventListener('click', function () {
      var abierto = nav.classList.toggle('abierto');
      boton.setAttribute('aria-expanded', abierto);
    });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') { nav.classList.remove('abierto'); boton.setAttribute('aria-expanded', false); } });
  }

  // Próximo programa: el primero que aún no terminó. Si todos pasaron, se oculta la franja.
  var items = document.querySelectorAll('.proximo__item');
  var siguiente = Array.prototype.find.call(items, function (a) { return a.dataset.fin >= hoy; });
  items.forEach(function (a) { a.hidden = a !== siguiente; });
  if (!siguiente && items.length) document.getElementById('proximo').hidden = true;

  // Agenda: los programas que ya pasaron se ven tenues.
  document.querySelectorAll('.fecha').forEach(function (f) { if (f.dataset.fin < hoy) f.classList.add('es-pasado'); });

  document.querySelectorAll('.filtros button').forEach(function (b) {
    b.addEventListener('click', function () {
      var tipo = b.dataset.tipo;
      document.querySelectorAll('.filtros button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      document.querySelectorAll('.fecha').forEach(function (f) { f.hidden = tipo !== 'todo' && f.dataset.tipo !== tipo; });
    });
  });

  // YouTube solo se carga cuando la persona toca la lista (página más liviana y sin rastreo previo).
  document.querySelectorAll('.lista').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/videoseries?list=' + encodeURIComponent(b.dataset.lista) + '&autoplay=1';
      f.title = b.textContent.trim();
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      b.replaceWith(f);
    });
  });
})();
