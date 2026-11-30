import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, PK, PILL_DOSE } from '../config/balance.js';
import { FONT_FAMILY } from '../config/art.js';
import { playSceneMusic } from '../utils/music.js';

// Recortes exactos dentro de public/assets/maps/tilesets/props_mexas.png (288x320)
const MEXA_FRAMES = {
  unam: { x: 196, y: 32, w: 44, h: 14 },
  simi: { x: 128, y: 32, w: 64, h: 48 },
  frutas: { x: 36, y: 130, w: 71, h: 62 },
  bici: { x: 2, y: 227, w: 42, h: 29 },
  puestos: { x: 64, y: 224, w: 144, h: 32 },
  vitrina: { x: 224, y: 224, w: 31, h: 32 },
  taxi: { x: 16, y: 268, w: 126, h: 35 }
};

const TABS = [
  { id: 'plasma', label: 'CONCENTRACIÓN' },
  { id: 'pk', label: 'FARMACOCINÉTICA' },
  { id: 'anxiety', label: 'ANSIEDAD' }
];

export default class InfoScene extends Phaser.Scene {
  constructor() {
    super('InfoScene');
  }

  create() {
    this.activeTab = 0;
    this.leaving = false;
    this.reducedEffects = Boolean(this.registry.get('reducedEffects'));

    this.registerMexaFrames();
    this.createBackdropScene();
    this.createHeader();
    this.createTabs();
    this.createContentPanel();
    this.bindKeyboard();

    this.selectTab(0);
    this.bgm = playSceneMusic(this, 'bgm_menu', 0.45);

    if (!this.reducedEffects) {
      this.cameras.main.fadeIn(220, 0, 0, 0);
    }
  }

  registerMexaFrames() {
    const tex = this.textures.get('ts_props_mexas');
    if (!tex) return;
    for (const [name, f] of Object.entries(MEXA_FRAMES)) {
      if (!tex.has(name)) {
        tex.add(name, 0, f.x, f.y, f.w, f.h);
      }
    }
  }

  createBackdropScene() {
    // Cielo y parallax diurno de la ciudad
    this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'bg_sky')
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(0);

    this.add.tileSprite(0, GAME_HEIGHT - 32 - 288, GAME_WIDTH, 288, 'bg_far')
      .setOrigin(0, 0)
      .setTileScale(2, 2)
      .setDepth(1);

    this.add.tileSprite(0, GAME_HEIGHT - 32 - 224, GAME_WIDTH, 224, 'bg_near')
      .setOrigin(0, 0)
      .setTileScale(2, 2)
      .setDepth(2);

    // Banqueta inferior
    this.add.tileSprite(0, GAME_HEIGHT - 32, GAME_WIDTH, 32, 'ground_sidewalk')
      .setOrigin(0, 0)
      .setTileScale(2, 2)
      .setDepth(3);

    // Velo suave para dar protagonismo al panel educativo sin ocultar la escena mexa
    const veil = this.add.graphics().setDepth(4);
    veil.fillStyle(0x110b1f, 0.38);
    veil.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT - 32);

    const groundY = GAME_HEIGHT - 32;

    // --- Escena callejera mexa (izquierda y derecha) ---
    // Izquierda: puesto de frutas, bici de tamales y peatones
    if (this.textures.exists('ts_props_mexas')) {
      this.add.image(88, groundY, 'ts_props_mexas', 'frutas')
        .setOrigin(0.5, 1)
        .setScale(1.6)
        .setDepth(6);

      this.add.image(204, groundY, 'ts_props_mexas', 'bici')
        .setOrigin(0.5, 1)
        .setScale(1.6)
        .setDepth(7);

      // Derecha: puesto callejero, taxi rosa CDMX y cartel Dr. Simi + UNAM
      this.add.image(GAME_WIDTH - 240, groundY, 'ts_props_mexas', 'vitrina')
        .setOrigin(0.5, 1)
        .setScale(1.55)
        .setDepth(6);

      this.add.image(GAME_WIDTH - 108, groundY + 2, 'ts_props_mexas', 'taxi')
        .setOrigin(0.5, 1)
        .setScale(1.5)
        .setDepth(7);

      // Letrero Dr. Simi decorativo arriba a la derecha
      this.add.image(GAME_WIDTH - 68, 52, 'ts_props_mexas', 'simi')
        .setOrigin(0.5, 0.5)
        .setScale(1.25)
        .setDepth(6);

      // Detalle UNAM sobre la franja azul derecha (bajo el cartel del Dr. Simi)
      this.add.image(GAME_WIDTH - 70, 155, 'ts_props_mexas', 'unam')
        .setOrigin(0.5, 0.5)
        .setScale(1.6)
        .setDepth(6);
    }

    // Personajes: protagonista animado (idle; pies en y=48 del frame 64x64 -> +32 px a escala 2) + NPCs
    const hero = this.add.sprite(152, groundY + 32, 'player', 0)
      .setOrigin(0.5, 1)
      .setScale(2)
      .setDepth(8);
    if (!this.reducedEffects && this.anims.exists('idle')) {
      hero.play('idle');
    }

    this.add.image(34, groundY, 'npc_1')
      .setOrigin(0.5, 1)
      .setScale(1.45)
      .setDepth(8);

    this.add.image(GAME_WIDTH - 196, groundY, 'npc_2')
      .setOrigin(0.5, 1)
      .setScale(1.45)
      .setFlipX(true)
      .setDepth(8);

    this.add.image(GAME_WIDTH - 34, groundY, 'npc_3')
      .setOrigin(0.5, 1)
      .setScale(1.45)
      .setFlipX(true)
      .setDepth(8);
  }

  createHeader() {
    // Botón regresar al menú (arriba a la izquierda)
    const backBtn = this.add.container(86, 38).setDepth(20);
    const bg = this.add.image(0, 0, 'ui_buttons', 0)
      .setScale(2.7, 1.5)
      .setInteractive({ useHandCursor: true });

    const arrow = this.add.graphics();
    arrow.fillStyle(0x5b2c2a, 1);
    arrow.fillTriangle(-44, 0, -32, -7, -32, 7);
    arrow.fillRect(-33, -3, 10, 6);

    const lbl = this.add.text(12, -1, 'MENÚ', {
      fontFamily: FONT_FAMILY,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#5b2c2a',
      shadow: { offsetX: 0, offsetY: 1, color: '#ffe5bd', blur: 0, fill: true }
    }).setOrigin(0.5);

    backBtn.add([bg, arrow, lbl]);

    let pressed = false;
    const reset = () => {
      pressed = false;
      bg.setFrame(0);
      bg.clearTint();
      lbl.y = -1;
      arrow.y = 0;
    };

    bg.on('pointerover', () => bg.setTint(0xfff5e4));
    bg.on('pointerout', reset);
    bg.on('pointerdown', () => {
      pressed = true;
      bg.setFrame(1);
      lbl.y = 2;
      arrow.y = 3;
    });
    bg.on('pointerup', () => {
      if (!pressed) return;
      reset();
      this.goBackToMenu();
    });

    // Título principal
    this.add.text(GAME_WIDTH / 2 - 20, 36, 'GUÍA: FARMACOCINÉTICA Y ANSIEDAD', {
      fontFamily: FONT_FAMILY,
      fontSize: '24px',
      fontStyle: 'bold',
      color: '#fff4dc',
      stroke: '#241436',
      strokeThickness: 6
    }).setOrigin(0.5).setDepth(20);
  }

  createTabs() {
    this.tabButtons = [];
    const tabY = 86;
    const spacing = 204;
    const startX = GAME_WIDTH / 2 - spacing;

    TABS.forEach((tab, idx) => {
      const container = this.add.container(startX + idx * spacing, tabY).setDepth(20);
      const bg = this.add.image(0, 0, 'ui_buttons', 0)
        .setScale(3.9, 1.35)
        .setInteractive({ useHandCursor: true });

      const label = this.add.text(0, -1, tab.label, {
        fontFamily: FONT_FAMILY,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#5b2c2a'
      }).setOrigin(0.5);

      container.add([bg, label]);

      bg.on('pointerover', () => {
        if (this.activeTab !== idx) bg.setTint(0xfff5e4);
      });
      bg.on('pointerout', () => {
        if (this.activeTab !== idx) bg.clearTint();
      });
      bg.on('pointerup', () => {
        this.selectTab(idx);
      });

      this.tabButtons.push({ container, bg, label });
    });
  }

  createContentPanel() {
    const panelX = GAME_WIDTH / 2;
    const panelY = 276;
    const panelW = 680;
    const panelH = 324;

    // Fondo de tarjeta estilo pixel art (panel crema con borde café cálido)
    const card = this.add.graphics().setDepth(14);
    card.fillStyle(0x1b1029, 0.45);
    card.fillRoundedRect(panelX - panelW / 2 + 6, panelY - panelH / 2 + 6, panelW, panelH, 12);

    card.fillStyle(0xfdf2dc, 0.96);
    card.fillRoundedRect(panelX - panelW / 2, panelY - panelH / 2, panelW, panelH, 10);
    card.lineStyle(4, 0x6b3a2e, 1);
    card.strokeRoundedRect(panelX - panelW / 2, panelY - panelH / 2, panelW, panelH, 10);
    card.lineStyle(2, 0xd8a878, 0.85);
    card.strokeRoundedRect(panelX - panelW / 2 + 5, panelY - panelH / 2 + 5, panelW - 10, panelH - 10, 7);

    // Contenedor que se reconstruye al cambiar de pestaña
    this.contentContainer = this.add.container(panelX - panelW / 2 + 26, panelY - panelH / 2 + 20)
      .setDepth(16);
    this.contentWidth = panelW - 52;

    // Pie de página discreto
    this.add.text(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 16,
      '1 / 2 / 3 o Flechas: cambiar tema  ·  ESC: volver al menú',
      {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        color: '#ffe8c2',
        stroke: '#1a0f26',
        strokeThickness: 4
      }
    ).setOrigin(0.5).setDepth(20);
  }

  selectTab(index) {
    this.activeTab = Phaser.Math.Wrap(index, 0, TABS.length);

    this.tabButtons.forEach((btn, i) => {
      const selected = i === this.activeTab;
      btn.bg.setFrame(selected ? 1 : 0);
      btn.bg.setTint(selected ? 0xffe4a8 : 0xffffff);
      btn.label.y = selected ? 2 : -1;
      btn.label.setColor(selected ? '#3a1614' : '#6e3d35');
    });

    this.contentContainer.removeAll(true);

    if (this.activeTab === 0) {
      this.renderPlasmaTab();
    } else if (this.activeTab === 1) {
      this.renderPharmacokineticsTab();
    } else {
      this.renderAnxietyTab();
    }
  }

  addTitle(text, y = 0) {
    const t = this.add.text(0, y, text, {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      fontStyle: 'bold',
      color: '#4a201d'
    });
    this.contentContainer.add(t);
    return t;
  }

  addBody(text, x, y, width, size = '14px', color = '#4c2c24') {
    const t = this.add.text(x, y, text, {
      fontFamily: FONT_FAMILY,
      fontSize: size,
      color,
      lineSpacing: 5,
      wordWrap: { width, useAdvancedWrap: true }
    });
    this.contentContainer.add(t);
    return t;
  }

  renderPlasmaTab() {
    const w = this.contentWidth;
    this.addTitle('¿Qué es la concentración plasmática?', 0);
    this.addBody(
      'Es la cantidad de medicamento disuelto en el plasma sanguíneo en un momento dado. ' +
      'Para que un tratamiento sea seguro y efectivo, debe mantenerse dentro de la ventana terapéutica.',
      0, 30, w
    );

    // Diagrama de curva C(t) con zonas coloreadas
    const gx = 0;
    const gy = 86;
    const gw = 320;
    const gh = 132;
    const g = this.add.graphics();

    // Fondo del gráfico
    g.fillStyle(0x231733, 1);
    g.fillRoundedRect(gx, gy, gw, gh, 6);

    // Bandas horizontales: letal/tóxica (arriba), ventana óptima (medio), subterapéutica (abajo)
    const yFromC = (c) => gy + gh - 12 - (c / 100) * (gh - 24);
    const yTox = yFromC(PK.toxicLevel);
    const yMax = yFromC(PK.therapeuticMax);
    const yMin = yFromC(PK.therapeuticMin);

    g.fillStyle(0xd93848, 0.35);
    g.fillRect(gx + 8, gy + 8, gw - 16, yTox - (gy + 8));

    g.fillStyle(0x24b866, 0.35);
    g.fillRect(gx + 8, yMax, gw - 16, yMin - yMax);

    g.fillStyle(0x3a64b8, 0.25);
    g.fillRect(gx + 8, yMin, gw - 16, gy + gh - 8 - yMin);

    // Líneas guía
    g.lineStyle(1, 0xff7080, 0.8);
    g.lineBetween(gx + 8, yTox, gx + gw - 8, yTox);
    g.lineStyle(1, 0x55ee99, 0.9);
    g.lineBetween(gx + 8, yMax, gx + gw - 8, yMax);
    g.lineBetween(gx + 8, yMin, gx + gw - 8, yMin);

    // Curva exponencial simulada con 2 dosis
    g.lineStyle(3, 0xffe484, 1);
    const pts = [];
    let c = PK.initialConcentration;
    for (let i = 0; i <= 60; i++) {
      if (i === 24 || i === 44) c = Math.min(100, c + PILL_DOSE);
      const px = gx + 12 + (i / 60) * (gw - 24);
      const py = yFromC(c);
      pts.push({ x: px, y: py });
      c *= Math.exp(-PK.ke * 0.55);
    }
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.strokePath();

    this.contentContainer.add(g);

    // Etiquetas del gráfico
    const labelStyle = { fontFamily: FONT_FAMILY, fontSize: '11px', color: '#ffffff' };
    this.contentContainer.add([
      this.add.text(gx + 14, gy + 10, 'Tóxica (≥80)', { ...labelStyle, color: '#ff9ea8' }),
      this.add.text(gx + 14, yMax + 4, 'Ventana óptima (20–60)', { ...labelStyle, color: '#99ffbe' }),
      this.add.text(gx + 14, yMin + 4, 'Subterapéutica (<20)', { ...labelStyle, color: '#a8c8ff' }),
      this.add.text(gx + gw - 12, gy + gh - 18, 'Tiempo →', { ...labelStyle, color: '#ffe484' }).setOrigin(1, 0)
    ]);

    // Explicación lateral de las 3 zonas
    const rx = 340;
    const rw = w - rx;
    this.addBody('• Zona verde (óptima): efecto terapéutico estable y seguro.', rx, 88, rw, '13px', '#1e6b3e');
    this.addBody('• Bajo el mínimo: la dosis no alcanza y reaparecen los síntomas.', rx, 132, rw, '13px', '#284a8a');
    this.addBody('• Zona tóxica / letal: tomar dosis muy seguidas provoca mareo, sedación o sobredosis.', rx, 176, rw, '13px', '#9e1c2b');

    this.addBody(
      `En Neurocosos cada pastilla suma +${PILL_DOSE} unidades: debes elegir cuándo tomarla y cuándo esquivarla.`,
      0, 232, w, '13px', '#5b2c2a'
    );
  }

  renderPharmacokineticsTab() {
    const w = this.contentWidth;
    this.addTitle('Farmacocinética: el viaje del fármaco (ADME)', 0);
    this.addBody(
      'Estudia lo que el organismo le hace al medicamento desde que entra hasta que se elimina:',
      0, 28, w
    );

    const cards = [
      { tag: 'A', name: 'Absorción', desc: 'Paso del medicamento al torrente sanguíneo (al recoger una pastilla en el nivel).', color: 0x2e8b57 },
      { tag: 'D', name: 'Distribución', desc: 'Transporte por la sangre hacia los tejidos y el sistema nervioso central.', color: 0x3b6cb7 },
      { tag: 'M', name: 'Metabolismo', desc: 'Transformación química (sobre todo en el hígado) para inactivar el fármaco.', color: 0xb87324 },
      { tag: 'E', name: 'Eliminación', desc: 'Salida gradual del cuerpo; la concentración decae según C(t) = C₀ · e^(-ke·t).', color: 0x8f3a84 }
    ];

    const colW = (w - 16) / 2;
    const cardH = 66;
    const startY = 62;

    cards.forEach((item, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = col * (colW + 16);
      const cy = startY + row * (cardH + 10);

      const box = this.add.graphics();
      box.fillStyle(0xf5e2be, 1);
      box.fillRoundedRect(cx, cy, colW, cardH, 6);
      box.lineStyle(2, item.color, 0.85);
      box.strokeRoundedRect(cx, cy, colW, cardH, 6);

      box.fillStyle(item.color, 1);
      box.fillRoundedRect(cx + 8, cy + 10, 28, 28, 5);
      this.contentContainer.add(box);

      this.contentContainer.add(
        this.add.text(cx + 22, cy + 24, item.tag, {
          fontFamily: FONT_FAMILY,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#ffffff'
        }).setOrigin(0.5)
      );
      this.contentContainer.add(
        this.add.text(cx + 44, cy + 8, item.name, {
          fontFamily: FONT_FAMILY,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#3f1e1a'
        })
      );
      this.addBody(item.desc, cx + 44, cy + 26, colW - 52, '12px', '#5a352a');
    });

    // Recuadro de vida media
    const footY = 216;
    const footBg = this.add.graphics();
    footBg.fillStyle(0x231733, 0.92);
    footBg.fillRoundedRect(0, footY, w, 58, 6);
    this.contentContainer.add(footBg);

    const halfLife = (Math.LN2 / PK.ke).toFixed(1);
    this.addBody(
      `Vida media (t½ = ln 2 / ke): tiempo que tarda la concentración en reducirse a la mitad. ` +
      `En el juego está acelerada (~${halfLife} s) para simular horas de tratamiento en pocos minutos.`,
      12, footY + 10, w - 24, '13px', '#ffe8c2'
    );
  }

  renderAnxietyTab() {
    const w = this.contentWidth;
    this.addTitle('Ansiedad y adherencia al tratamiento', 0);
    this.addBody(
      'La ansiedad es una respuesta natural de alerta del sistema nervioso. Cuando se vuelve intensa o persistente, ' +
      'puede requerir acompañamiento psicológico y, en algunos casos, tratamiento farmacológico supervisado.',
      0, 28, w
    );

    // Dos columnas: concentración baja vs concentración alta
    const colW = (w - 16) / 2;
    const boxY = 92;
    const boxH = 122;

    const g = this.add.graphics();
    g.fillStyle(0xe6eefc, 1);
    g.fillRoundedRect(0, boxY, colW, boxH, 6);
    g.lineStyle(2, 0x3b6cb7, 0.85);
    g.strokeRoundedRect(0, boxY, colW, boxH, 6);

    g.fillStyle(0xfce6e8, 1);
    g.fillRoundedRect(colW + 16, boxY, colW, boxH, 6);
    g.lineStyle(2, 0xc23848, 0.85);
    g.strokeRoundedRect(colW + 16, boxY, colW, boxH, 6);
    this.contentContainer.add(g);

    this.addBody('Si la dosis baja demasiado:', 12, boxY + 8, colW - 24, '14px', '#1e3f7a');
    this.addBody(
      '• Taquicardia y respiración agitada\n' +
      '• Temblor visual e inquietud motora\n' +
      '• Hipervigilancia y pensamientos intrusivos\n' +
      '• Sobrecarga sensorial o bloqueo',
      12, boxY + 30, colW - 24, '12px', '#2b3c5c'
    );

    this.addBody('Si la dosis sube en exceso:', colW + 28, boxY + 8, colW - 24, '14px', '#8f1b28');
    this.addBody(
      '• Mareo y pérdida de equilibrio\n' +
      '• Visión borrosa y pesadez\n' +
      '• Sedación y respuesta lenta\n' +
      '• Riesgo de toxicidad / sobredosis',
      colW + 28, boxY + 30, colW - 24, '12px', '#5c242b'
    );

    const noteY = 224;
    const noteBg = this.add.graphics();
    noteBg.fillStyle(0x234c36, 0.92);
    noteBg.fillRoundedRect(0, noteY, w, 50, 6);
    this.contentContainer.add(noteBg);

    this.addBody(
      'Recuerda: este juego tiene fines educativos y de divulgación. Nunca ajustes ni suspendas un ' +
      'medicamento sin consultar a un profesional de la salud.',
      12, noteY + 9, w - 24, '13px', '#e4ffef'
    );
  }

  bindKeyboard() {
    this.input.keyboard.on('keydown-ESC', () => this.goBackToMenu());
    this.input.keyboard.on('keydown-LEFT', () => this.selectTab(this.activeTab - 1));
    this.input.keyboard.on('keydown-RIGHT', () => this.selectTab(this.activeTab + 1));
    this.input.keyboard.on('keydown-ONE', () => this.selectTab(0));
    this.input.keyboard.on('keydown-TWO', () => this.selectTab(1));
    this.input.keyboard.on('keydown-THREE', () => this.selectTab(2));
  }

  goBackToMenu() {
    if (this.leaving) return;
    this.leaving = true;

    if (this.reducedEffects) {
      this.scene.start('MenuScene');
      return;
    }

    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('MenuScene');
    });
    this.cameras.main.fadeOut(180, 0, 0, 0);
  }
}
