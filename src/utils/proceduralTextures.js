/**
 * Texturas provisionales generadas por código.
 * Se sustituirán por los assets finales (ver ASSETS.md) usando las mismas claves.
 * Jugador, suelo, plataformas, props, meta y fondos ya vienen de Mucho Pixels (ver config/art.js).
 */
export default function createProceduralTextures(scene) {
  const tex = scene.textures;
  const g = scene.add.graphics();
  const make = (key, w, h, draw) => {
    if (tex.exists(key)) return;
    g.clear();
    draw(g);
    g.generateTexture(key, w, h);
  };

  make('pill', 16, 16, (g) => {
    g.fillStyle(0xffffff, 1).fillCircle(8, 8, 8);
    g.fillStyle(0xff66aa, 1).fillCircle(8, 8, 5);
  });

  g.destroy();
}
