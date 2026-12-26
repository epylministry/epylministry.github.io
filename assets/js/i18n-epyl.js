/* Extra text for the EPYL site, in the four languages. */
(function () {
  var add = {
    en: { 'door.visit': 'Visit its site' },
    es: { 'door.visit': 'Visitar su sitio' },
    de: { 'door.visit': 'Zur Website' },
    fr: { 'door.visit': 'Visiter son site' }
  };
  for (var l in add) Object.assign(I18N[l] = I18N[l] || {}, add[l]);
})();
