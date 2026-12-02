/* ---------- Ciste de Crète (Cistus creticus) low-poly, construit en three.js (aucun modèle à charger) ----------
   Même principe que le composant plante-3d de l'exemple du jardin :
   - la plante est modélisée « Y vers le haut » puis redressée pour sortir du bois (+Z de la cible) ;
   - pousser() la fait grandir branche par branche, puis les fleurs s'ouvrent.
   Usage : <a-entity ciste-3d></a-entity> dans une ancre mindar-image-target. */
AFRAME.registerComponent('ciste-3d', {
  init() {
    const THREE = AFRAME.THREE;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    // tirage pseudo-aléatoire reproductible : le buisson a toujours la même forme
    let a = 7;
    const hasard = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const entre = (min, max) => min + (max - min) * hasard();

    // matériaux partagés par toutes les branches
    const matFeuilles = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide });
    const matTige = new THREE.MeshStandardMaterial({ color: 0x7a5a45, flatShading: true, roughness: 0.95 });
    const matFleur = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide });
    const mat = (color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 });

    // donne une couleur unie (avec une petite variation) à une géométrie qui n'en a pas
    const teinter = (g, couleur, variation = 0) => {
      const c = new THREE.Color(couleur).multiplyScalar(1 + (hasard() - 0.5) * variation);
      const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    };
    // fusionne plusieurs géométries en une seule : un seul draw call par matériau, c'est plus fluide sur téléphone
    const fusionner = (liste) => {
      const pos = [], col = [];
      for (const g0 of liste) {
        const g = g0.index ? g0.toNonIndexed() : g0;
        const p = g.getAttribute('position').array, c = g.getAttribute('color');
        for (let i = 0; i < p.length; i++) pos.push(p[i]);
        if (c) for (let i = 0; i < c.array.length; i++) col.push(c.array[i]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    };
    // géométrie en grille (nu × nv points) à partir d'une fonction (u, v) -> [x, y, z, couleur]
    const grille = (nu, nv, f) => {
      const pos = [], col = [], idx = [];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const [x, y, z, c] = f(i / (nu - 1), j / (nv - 1));
        pos.push(x, y, z); col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
        const p = i * nv + j;
        idx.push(p, p + nv, p + 1, p + 1, p + nv, p + nv + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    };
    // repère local -> monde : x = direction, z ≈ normale voulue
    const repere = (pos, x, normale) => {
      x = x.clone().normalize();
      const z = normale.clone().addScaledVector(x, -normale.dot(x)).normalize();
      const y = new THREE.Vector3().crossVectors(z, x);
      return new THREE.Matrix4().makeBasis(x, y, z).setPosition(pos);
    };

    /* --- feuille du ciste : ovale, vert-gris, bord ondulé, pliée sur la nervure (longueur sur +X, normale +Z) --- */
    const VERT = new THREE.Color(0x7d9a6c), NERVURE = new THREE.Color(0x92ad80);
    const feuille = (L) => {
      const phase = entre(0, 6.3);
      return grille(7, 5, (u, t) => {
        const v = t * 2 - 1;
        const larg = 0.42 * L * Math.pow(u, 0.6) * Math.pow(1 - u, 0.8) * 1.7;
        const z = 0.12 * L * Math.abs(v) - 0.18 * L * u * u + 0.07 * L * Math.abs(v) * Math.sin(u * 10 + phase);
        const c = (Math.abs(v) < 0.3 ? NERVURE : VERT).clone().multiplyScalar(0.92 + hasard() * 0.16);
        return [u * L, v * larg, z, c];
      });
    };

    /* --- fleur : 5 pétales roses froissés, base jaune, dôme d'étamines (modélisée « Y vers le haut ») --- */
    const ROSE = new THREE.Color(0xd9549f), JAUNE = new THREE.Color(0xf7d24a);
    const fleur = (R) => {
      const morceaux = [];
      for (let k = 0; k < 5; k++) {
        const ph = entre(0, 6.3), demi = 0.72;
        const petale = grille(5, 7, (u, t) => {
          const r = (0.12 + 0.88 * u) * R, ang = (t * 2 - 1) * demi * (0.45 + 0.55 * Math.min(1, u / 0.7));
          const y = 0.28 * R * u * u + 0.09 * R * u * Math.sin(ang * 11 + u * 7 + ph) + k * 0.0015;
          const c = ROSE.clone().lerp(JAUNE, Math.max(0, 1 - u / 0.28)).multiplyScalar(0.9 + 0.12 * u);
          return [r * Math.cos(ang), y, r * Math.sin(ang), c];
        });
        petale.rotateY(k * Math.PI * 2 / 5 + entre(-0.08, 0.08));
        morceaux.push(petale);
      }
      morceaux.push(teinter(new THREE.SphereGeometry(0.1 * R, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0x9bb04a));
      for (let i = 0; i < 26; i++) {
        const ang = (i / 26) * Math.PI * 2 + entre(-0.1, 0.1), incl = entre(0.35, 0.75), l = entre(0.26, 0.36) * R;
        const dir = V(Math.cos(ang) * Math.sin(incl), Math.cos(incl), Math.sin(ang) * Math.sin(incl));
        const pied = V(Math.cos(ang) * 0.08 * R, 0.02 * R, Math.sin(ang) * 0.08 * R);
        const fil = teinter(new THREE.CylinderGeometry(0.008 * R, 0.008 * R, l, 3), 0xf3c63c);
        fil.applyMatrix4(new THREE.Matrix4().makeBasis(...(() => {
          const y = dir, x = new THREE.Vector3().crossVectors(y, V(0, 0, 1)).normalize(), z = new THREE.Vector3().crossVectors(x, y);
          return [x, y, z];
        })()).setPosition(pied.clone().addScaledVector(dir, l / 2)));
        const anthere = teinter(new THREE.IcosahedronGeometry(0.035 * R, 0), 0xf59e1b);
        anthere.translate(...pied.clone().addScaledVector(dir, l).toArray());
        morceaux.push(fil, anthere);
      }
      return fusionner(morceaux);
    };

    /* --- bouton floral : ovoïde vert à pointe rosée --- */
    const bouton = (taille) => {
      const g = new THREE.SphereGeometry(taille, 6, 4);
      g.scale(1, 1.5, 1); g.translate(0, taille * 1.2, 0);
      const p = g.getAttribute('position'), col = [];
      for (let i = 0; i < p.count; i++) {
        const c = p.getY(i) > taille * 2 ? new THREE.Color(0xc46a92) : new THREE.Color(0x6f8a52);
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    };

    /* ---------- assemblage ---------- */
    const support = new THREE.Group();
    this.el.setObject3D('ciste', support);
    this.parts = [];
    this.t0 = null;

    // ombre de contact, posée sur le bois
    const ombre = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    ombre.position.z = 0.001;
    support.add(ombre);

    const plante = new THREE.Group();
    plante.rotation.x = Math.PI / 2;    // Y (modèle) -> +Z (sort du tracker)
    plante.scale.setScalar(0.85);
    support.add(plante);

    // pot en terre cuite (mêmes cotes que l'exemple du jardin)
    const pot = new THREE.Group();
    const corps = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.105, 0.2, 10), mat(0xc4673f));
    corps.position.y = 0.1;
    const rebord = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.036, 10), mat(0xd27a50));
    rebord.position.y = 0.205;
    const terre = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.012, 10), mat(0x3a2a20));
    terre.position.y = 0.224;
    pot.add(corps, rebord, terre);
    plante.add(pot);
    this.parts.push({ obj: pot, delai: 0, duree: 0.5 });

    const base = V(0, 0.225, 0), haut = V(0, 1, 0);

    // une branche = un tube le long d'une courbe ; renvoie ses points pour y accrocher feuilles et rameaux
    const branche = (depart, dir, longueur, rayon, tiges) => {
      const pts = [depart.clone()], d = dir.clone().normalize();
      for (let i = 0; i < 5; i++) {
        d.add(V(entre(-0.2, 0.2), 0.04, entre(-0.2, 0.2))).normalize();   // un peu de hasard + phototropisme
        pts.push(pts[pts.length - 1].clone().addScaledVector(d, longueur / 5));
      }
      tiges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, rayon, 5));
      return pts;
    };
    // paires de feuilles opposées, décalées d'un quart de tour à chaque nœud (décussées)
    const feuilles = (pts, debut, liste) => {
      for (let i = debut; i < pts.length; i++) {
        const t = pts[i].clone().sub(pts[i - 1]).normalize();
        let cote = new THREE.Vector3().crossVectors(t, Math.abs(t.y) < 0.95 ? haut : V(1, 0, 0)).normalize();
        if (i % 2) cote = new THREE.Vector3().crossVectors(t, cote);
        const L = entre(0.1, 0.13) * (i === pts.length - 1 ? 0.7 : 1);
        for (const s of [1, -1]) {
          const dir = cote.clone().multiplyScalar(0.8 * s).addScaledVector(t, 0.55).add(V(0, 0.15, 0));
          liste.push(feuille(L).applyMatrix4(repere(pts[i], dir, haut.clone().addScaledVector(t, 0.3))));
        }
      }
    };
    // bout de rameau : une fleur (groupe à part, pour qu'elle s'ouvre après la branche) ou des boutons
    const bout = (pts, avecFleur, liste, delai, groupe) => {
      const tip = pts[pts.length - 1], t = tip.clone().sub(pts[pts.length - 2]).normalize();
      if (avecFleur) {
        const g = new THREE.Group();
        g.position.copy(tip);
        const regard = t.clone().multiplyScalar(0.5).add(haut).add(V(entre(-0.3, 0.3), 0, entre(-0.3, 0.3))).normalize();
        g.quaternion.setFromUnitVectors(haut, regard);
        g.add(new THREE.Mesh(fleur(entre(0.055, 0.068)), matFleur));
        groupe.add(g);
        this.parts.push({ obj: g, delai: delai + entre(0.55, 0.9), duree: 0.7 });
      }
      const n = avecFleur ? Math.floor(entre(0, 2)) : Math.floor(entre(1, 3));
      for (let b = 0; b < n; b++) {
        const cote = new THREE.Vector3().crossVectors(t, V(entre(-1, 1), entre(-1, 1), entre(-1, 1))).normalize();
        const dir = cote.addScaledVector(t, 0.3).normalize();
        const axe = dir.clone().add(V(0, 0.5, 0)).normalize();          // le bouton pointe vers le haut et l'extérieur
        const m = new THREE.Matrix4().compose(tip.clone().addScaledVector(dir, 0.02),
          new THREE.Quaternion().setFromUnitVectors(haut, axe), V(1, 1, 1));
        liste.push(bouton(0.016).applyMatrix4(m));
      }
    };

    const NB = 6;
    for (let k = 0; k < NB; k++) {
      const az = (k / NB) * Math.PI * 2 + entre(-0.3, 0.3), ecart = entre(1.0, 1.5);
      const tiges = [], vert = [], delai = 0.25 + k * 0.12;
      const g = new THREE.Group();
      g.position.copy(base);
      const pts = branche(V(Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02),
        V(Math.cos(az) * ecart, 1, Math.sin(az) * ecart), entre(0.4, 0.48), 0.011, tiges);
      feuilles(pts, 2, vert);
      bout(pts, true, vert, delai, g);
      // trois rameaux secondaires
      const nr = 3;
      for (let r = 0; r < nr; r++) {
        const i = 1 + r, t = pts[i + 1].clone().sub(pts[i]).normalize();
        const cote = new THREE.Vector3().crossVectors(t, V(entre(-1, 1), entre(-1, 1), entre(-1, 1))).normalize();
        const p2 = branche(pts[i], t.clone().multiplyScalar(0.6).addScaledVector(cote, 0.7).add(V(0, 0.25, 0)),
          entre(0.22, 0.3), 0.007, tiges);
        feuilles(p2, 1, vert);
        bout(p2, hasard() < 0.5, vert, delai, g);
      }
      g.add(new THREE.Mesh(fusionner(tiges.map((t) => teinter(t, 0x7a5a45))), matTige),
            new THREE.Mesh(fusionner(vert), matFeuilles));
      plante.add(g);
      this.parts.push({ obj: g, delai, duree: 0.9, phase: k * 1.7, vit: 0.9 + (k % 3) * 0.25 });
    }

    this.reset();
  },

  reset() { this.parts.forEach((p) => p.obj.scale.setScalar(0.0001)); },
  pousser() { this.reset(); this.t0 = this.el.sceneEl.time; },

  tick(time) {
    if (this.t0 === null) return;
    const e = (time - this.t0) / 1000;
    for (const p of this.parts) {
      const u = Math.min(1, Math.max(0, (e - p.delai) / p.duree));
      const c1 = 1.70158, c3 = c1 + 1;                              // easeOutBack
      const s = u <= 0 ? 0.0001 : 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
      p.obj.scale.setScalar(Math.max(0.0001, s));
      if (p.phase !== undefined) {                                  // léger balancement des branches
        p.obj.rotation.x = Math.sin(e * p.vit + p.phase) * 0.03 * u;
        p.obj.rotation.z = Math.cos(e * p.vit * 0.8 + p.phase) * 0.03 * u;
      }
    }
  },
});
