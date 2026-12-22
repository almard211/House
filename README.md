# Interactive 3D house
Static site, no build step. Upload this folder to any web host (it must be served over http/https, not opened as a file).
- index.html, app.js: interface, navigation, collision
- model.json: packed geometry; house.json: materials, rooms, walls, collision map; visible.json: what each room can see
- light.jpg: pre-computed lighting and shadows; tex/: materials; voice/: Arabic narration; lib/three.js: Three.js (MIT licence)
