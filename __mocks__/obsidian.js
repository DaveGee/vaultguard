export class Plugin {
    constructor(app, manifest) {
        this.app = app;
        this.manifest = manifest;
    }
    async loadData() { return null; }
    async saveData() {}
    addCommand() {}
    addRibbonIcon() {}
    addSettingTab() {}
    registerDomEvent() {}
}

export class Modal {
    constructor(app) { this.app = app; }
    open() {}
    close() {}
}

export class PluginSettingTab {
    constructor(app, plugin) {
        this.app = app;
        this.plugin = plugin;
    }
}

export class Notice {
    constructor(_message, _duration) {}
}

export class Setting {
    constructor(_containerEl) {
        this.infoEl = { appendChild: () => {} };
        this.controlEl = { createEl: () => ({ addEventListener: () => {}, innerHTML: '' }) };
    }
    setName() { return this; }
    setDesc() { return this; }
    addToggle(cb) { cb({ setValue: () => this, onChange: () => this }); return this; }
    addText(cb) { cb({ setValue: () => this, setPlaceholder: () => this, onChange: () => this }); return this; }
    addDropdown(cb) { cb({ addOption: () => this, setValue: () => this, onChange: () => this }); return this; }
    addSlider(cb) { cb({ setLimits: () => this, setValue: () => this, setDynamicTooltip: () => this, onChange: () => this }); return this; }
    addButton(cb) { cb({ setButtonText: () => this, setCta: () => this, onClick: () => this, disabled: false }); return this; }
}
