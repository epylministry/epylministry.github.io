---
layout: null
sitemap: false
---
// Lo que usa la portada. Sale solo de _data y de las cartas; cada texto va en [inglés, español, alemán, francés].
const DATOS = {
lugares: {{ site.data.lugares.lugares | jsonify }},
cursos: {{ site.data.cursos | jsonify }},
agenda: [{% for a in site.data.agenda %}
{"a":"{{ a.start | date: '%Y-%m-%d' }}","b":"{{ a.end | date: '%Y-%m-%d' }}","k":"{{ a.kind }}"{% if a.course %},"t":[{{ a.course | jsonify }},{{ a.course_es | default: a.course | jsonify }},{{ a.course_de | default: a.course | jsonify }},{{ a.course_fr | default: a.course | jsonify }}]{% endif %},"l":[{{ a.place | jsonify }},{{ a.place_es | default: a.place | jsonify }},{{ a.place_de | default: a.place | jsonify }},{{ a.place_fr | default: a.place | jsonify }}]{% if a.teacher %},"m":{{ a.teacher | jsonify }}{% endif %}}{% unless forloop.last %},{% endunless %}{% endfor %}],
cartas: [{% for p in site.posts %}{% unless p.kind == "Church" %}
{"d":"{{ p.date | date: '%Y-%m-%d' }}","u":{{ p.url | jsonify }},"l":{{ p.place | jsonify }},"p":{{ site.data.lugares.cartas[p.slug] | jsonify }},"t":[{{ p.title | jsonify }},{{ p.title_es | default: p.title | jsonify }},{{ p.title_de | default: p.title | jsonify }},{{ p.title_fr | default: p.title | jsonify }}]},{% endunless %}{% endfor %}]
};
