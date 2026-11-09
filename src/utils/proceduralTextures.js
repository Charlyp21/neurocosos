/**
 * Texturas provisionales generadas por código.
 * Se sustituirán por los assets finales (ver ASSETS.md) usando las mismas claves.
 * Suelo, plataformas y fondos ya vienen de City Mega Pack (ver config/art.js).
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

  make('goal', 32, 80, (g) => {
    g.fillStyle(0xffdd00, 1).fillRect(0, 0, 32, 80);
    g.fillStyle(0x553300, 1).fillRect(8, 24, 16, 56);
  });

  g.destroy();
}
