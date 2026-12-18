function initThreeBackground() {
      const canvas = document.getElementById('bg-canvas');
      if (!canvas || typeof THREE === 'undefined') return;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
      camera.position.z = 26;

      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      const shapes = [];
      const colors = [0x800020, 0xdc2626, 0xf43f5e, 0x9f1239];
      const geometries = [
        new THREE.IcosahedronGeometry(1.4, 0),
        new THREE.OctahedronGeometry(1.2, 0),
        new THREE.TorusGeometry(1.1, 0.35, 12, 24)
      ];

      for (let i = 0; i < 16; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: colors[i % colors.length],
          wireframe: true,
          transparent: true,
          opacity: 0.14
        });
        const mesh = new THREE.Mesh(geometries[i % geometries.length], mat);
        mesh.position.set(
          (Math.random() - 0.5) * 44,
          (Math.random() - 0.5) * 28,
          (Math.random() - 0.5) * 18
        );
        mesh.userData = {
          rx: (Math.random() - 0.5) * 0.008,
          ry: (Math.random() - 0.5) * 0.008,
          floatSpeed: 0.001 + Math.random() * 0.0015,
          floatOffset: Math.random() * Math.PI * 2
        };
        scene.add(mesh);
        shapes.push(mesh);
      }

      window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      });

      function animate() {
        requestAnimationFrame(animate);
        const now = Date.now();
        shapes.forEach(m => {
          m.rotation.x += m.userData.rx;
          m.rotation.y += m.userData.ry;
          m.position.y += Math.sin(now * m.userData.floatSpeed + m.userData.floatOffset) * 0.008;
        });
        renderer.render(scene, camera);
      }
      animate();
    }

    