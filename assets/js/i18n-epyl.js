/* Textos propios de EPYL. Cada fila: inglés, español, alemán, francés. */
function textos(filas) {
  ["en", "es", "de", "fr"].forEach((l, i) => { for (const k in filas) I18N[l][k] = filas[k][i]; });
}
textos({
  "nav.program": ["Program", "Programa", "Programm", "Programme"],
  "nav.courses": ["Courses", "Cursos", "Kurse", "Cours"],
  "nav.agenda": ["Calendar", "Agenda", "Kalender", "Agenda"],
  "nav.map": ["Map", "Mapa", "Karte", "Carte"],
  "nav.letters": ["Letters", "Cartas", "Briefe", "Lettres"],
  "footer.program": ["The EPYL program", "El programa EPYL", "Das EPYL-Programm", "Le programme EPYL"],
  "footer.courses": ["Courses on video", "Cursos en video", "Kurse auf Video", "Cours en vidéo"],
  "footer.archive": ["Archive since 2010", "Archivo desde 2010", "Archiv seit 2010", "Archives depuis 2010"],
  "footer.relief": ["Relief", "Relieve", "Relief", "Relief"],
});
