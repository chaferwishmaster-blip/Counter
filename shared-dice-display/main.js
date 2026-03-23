// main.js for Shared Dice Display module

// Register the scene control button
Hooks.on('getSceneControlButtons', (controls) => {
  controls.push({
    name: 'shared-dice',
    title: 'Shared Dice Display',
    icon: 'fas fa-dice-d20',
    layer: 'controls',
    tools: [{
      name: 'open-shared-dice',
      title: 'Open Shared Dice',
      icon: 'fas fa-dice-d20',
      onClick: () => openSharedDice()
    }]
  });
});

// Function to open the shared dice
async function openSharedDice() {
  const appearance = game.dice3d.getAppearanceForUser(game.user.id);
  const dieType = 'd20'; // Configurable in future
  const value = 20; // Default value

  // Broadcast to all clients
  game.socket.emit('module.shared-dice-display', {
    appearance,
    dieType,
    value,
    userId: game.user.id
  });
}

// Listen for the broadcast and open the window
Hooks.on('ready', () => {
  game.socket.on('module.shared-dice-display', (data) => {
    new SharedDiceApplication(data).render(true);
  });

  game.socket.on('module.shared-dice-display-update', (updateData) => {
    // Find the open application and update it
    const app = Object.values(ui.windows).find(w => w instanceof SharedDiceApplication && w.data.id === updateData.id);
    if (app) {
      app.data.value = updateData.value;
      app.renderDie();
    }
  });
});

// The Application class
class SharedDiceApplication extends Application {
  constructor(data) {
    super();
    this.data = data;
    this.data.id = randomID(); // Unique ID for updates
    this.scene = null;
    this.camera = null;
    this.renderer = null;
  }

  static get defaultOptions() {
    return mergeObject(super.defaultOptions, {
      id: 'shared-dice-display',
      template: null,
      width: 400,
      height: 500,
      resizable: true,
      title: 'Shared Dice Display'
    });
  }

  getData() {
    return this.data;
  }

  async _renderInner(data) {
    // Custom HTML
    const html = `
      <div class="shared-dice-container">
        <div class="dice-controls">
          <button class="dice-minus">-</button>
          <span class="dice-value">${data.value}</span>
          <button class="dice-plus">+</button>
        </div>
        <canvas id="dice-canvas" width="300" height="300"></canvas>
      </div>
    `;
    return $(html);
  }

  activateListeners(html) {
    super.activateListeners(html);

    html.find('.dice-plus').click(() => this.changeValue(1));
    html.find('.dice-minus').click(() => this.changeValue(-1));

    // Initialize Three.js scene
    this.initThreeJS();
    this.renderDie();
  }

  initThreeJS() {
    const canvas = this.element.find('#dice-canvas')[0];
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, canvas.width / canvas.height, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({ canvas });
    this.camera.position.z = 5;
  }

  async renderDie() {
    if (!this.scene) return;

    // Clear previous die
    this.scene.children = this.scene.children.filter(child => !(child.userData && child.userData.isDie));

    // Use DSN's DiceFactory to create the die mesh
    const factory = game.dice3d.DiceFactory;
    const die = factory.create(this.data.dieType, { appearance: this.data.appearance });
    die.setValue(this.data.value);

    // Assuming die has a mesh property
    const mesh = die.mesh;
    mesh.userData.isDie = true;
    this.scene.add(mesh);

    // Render the scene
    this.renderer.render(this.scene, this.camera);

    // Update the value display
    this.element.find('.dice-value').text(this.data.value);
  }

  changeValue(delta) {
    const maxValue = 20; // For d20
    this.data.value = Math.max(1, Math.min(this.data.value + delta, maxValue));
    this.renderDie();

    // Broadcast the update
    game.socket.emit('module.shared-dice-display-update', {
      value: this.data.value,
      id: this.data.id
    });
  }

  close() {
    // Clean up Three.js
    if (this.renderer) {
      this.renderer.dispose();
    }
    super.close();
  }
}