class MixerController {
    constructor() {
        this.isInitialized = false;
        this.isAmbientEnabled = false; // 环境音开关状态 - 初始为关闭
        this.knobRotations = new Map();
        this.settings = {
            masterVolume: 70,
            channels: {},
            activePreset: null,
            ambientEnabled: false // 初始为关闭状态
        };
        
        this.init();
    }

    async init() {
        try {
            console.log('开始初始化混音台控制器...');
            
            // 初始化音频引擎
            if (!window.audioEngine) {
                throw new Error('音频引擎未加载');
            }
            
            // 初始化音频引擎
            await window.audioEngine.initialize();
            console.log('音频引擎初始化完成');
            
            // 绑定事件监听器
            this.bindEventListeners();
            
            // 加载设置
            await this.loadSettings();
            
            // 应用保存的设置
            this.applySettings();
            console.log('设置应用完成');
            
            this.isInitialized = true;
            console.log('混音台控制器初始化成功');
            this.showNotification('音频系统初始化成功！调节音量滑块即可播放环境音');
        } catch (error) {
            console.error('混音台控制器初始化失败:', error);
            this.showError(`音频系统初始化失败: ${error.message}。请刷新页面重试`);
        }
    }

    bindEventListeners() {
        // 环境音开关按钮
        const ambientToggle = document.getElementById('ambientToggle');
        ambientToggle.addEventListener('click', () => this.toggleAmbientSound());
        
        // 主音量控制
        const masterVolume = document.getElementById('masterVolume');
        masterVolume.addEventListener('input', (e) => this.setMasterVolume(e.target.value));

        // 通道控制
        document.querySelectorAll('.channel').forEach(channel => {
            const soundKey = channel.dataset.sound;
            this.bindChannelEvents(channel, soundKey);
        });

        // 预设与功能按钮
        document.querySelectorAll('.preset-btn').forEach(btn => {
            if (btn.id === 'savePreset') {
                btn.addEventListener('click', () => this.saveCurrentSettings());
            } else if (btn.id === 'resetVolumes') {
                btn.addEventListener('click', () => this.resetAllVolumes());
            } else {
                const preset = btn.dataset.preset;
                if (preset) {
                    btn.addEventListener('click', () => this.applyPreset(preset));
                }
            }
        });

        // 键盘快捷键
        document.addEventListener('keydown', (e) => this.handleKeyboard(e));
    }

    bindChannelEvents(channel, soundKey) {
        // 静音按钮
        const muteBtn = channel.querySelector('.mute-btn');
        muteBtn.addEventListener('click', () => this.toggleMute(soundKey));

        // 音量推子
        const volumeFader = channel.querySelector('.volume-fader');
        volumeFader.addEventListener('input', (e) => {
            this.setChannelVolume(soundKey, e.target.value);
        });

        // EQ 旋钮
        const knobs = channel.querySelectorAll('.knob');
        knobs.forEach(knob => {
            this.bindKnobEvents(knob, soundKey);
        });
    }

    bindKnobEvents(knob, soundKey) {
        let isDragging = false;
        let startY = 0;
        let startRotation = 0;
        const param = knob.dataset.param;
        
        // 初始化旋钮旋转角度
        const knobKey = `${soundKey}-${param}`;
        if (!this.knobRotations.has(knobKey)) {
            this.knobRotations.set(knobKey, 0);
        }

        const startDrag = (e) => {
            isDragging = true;
            startY = e.clientY || e.touches[0].clientY;
            startRotation = this.knobRotations.get(knobKey);
            document.addEventListener('mousemove', drag);
            document.addEventListener('mouseup', endDrag);
            document.addEventListener('touchmove', drag);
            document.addEventListener('touchend', endDrag);
            e.preventDefault();
        };

        const drag = (e) => {
            if (!isDragging) return;
            
            const currentY = e.clientY || e.touches[0].clientY;
            const deltaY = startY - currentY;
            const rotationDelta = deltaY * 2; // 调整灵敏度
            
            let newRotation = startRotation + rotationDelta;
            newRotation = Math.max(-135, Math.min(135, newRotation)); // 限制旋转范围
            
            this.knobRotations.set(knobKey, newRotation);
            this.updateKnobVisual(knob, newRotation);
            this.updateEQParameter(soundKey, param, newRotation);
        };

        const endDrag = () => {
            isDragging = false;
            document.removeEventListener('mousemove', drag);
            document.removeEventListener('mouseup', endDrag);
            document.removeEventListener('touchmove', drag);
            document.removeEventListener('touchend', endDrag);
        };

        knob.addEventListener('mousedown', startDrag);
        knob.addEventListener('touchstart', startDrag);
        
        // 双击重置
        knob.addEventListener('dblclick', () => {
            this.knobRotations.set(knobKey, 0);
            this.updateKnobVisual(knob, 0);
            this.updateEQParameter(soundKey, param, 0);
        });
    }

    updateKnobVisual(knob, rotation) {
        const indicator = knob.querySelector('.knob-indicator');
        indicator.style.transform = `translateX(-50%) rotate(${rotation}deg)`;
    }

    updateEQParameter(soundKey, param, rotation) {
        // 将旋转角度转换为参数值
        const value = (rotation + 180) / 360; // 0-1范围
        
        if (window.audioEngine && window.audioEngine.sounds[soundKey]) {
            if (param === 'highpass') {
                window.audioEngine.setHighpassFilter(soundKey, value);
            } else if (param === 'lowpass') {
                window.audioEngine.setLowpassFilter(soundKey, value);
            }
        }
    }

    setMasterVolume(volume) {
        this.settings.masterVolume = parseInt(volume);
        window.audioEngine.setMasterVolume(volume);
        
        // 更新显示
        const display = document.querySelector('.volume-display');
        display.textContent = `${volume}%`;
        
        this.saveSettings();
    }

    setChannelVolume(soundKey, volume) {
        const normalizedVolume = volume / 100;
        console.log(`设置通道 ${soundKey} 音量: ${volume}% (${normalizedVolume})`);
        
        // 检查环境音是否开启
        if (!this.isAmbientEnabled) {
            console.log('环境音已关闭，无法播放音频');
            // 仍然更新UI显示，但不播放音频
            const channel = document.querySelector(`[data-sound="${soundKey}"]`);
            if (channel) {
                const volumeLabel = channel.querySelector('.volume-label');
                volumeLabel.textContent = `${volume}%`;
                
                const volumeFader = channel.querySelector('.volume-fader');
                volumeFader.value = volume;
            }
            
            // 保存设置
            if (!this.settings.channels[soundKey]) {
                this.settings.channels[soundKey] = {};
            }
            this.settings.channels[soundKey].volume = parseInt(volume);
            this.saveSettings();
            return;
        }
        
        // 更新音频引擎音量 - 直接传递百分比值，让audioEngine内部处理归一化
        window.audioEngine.setVolume(soundKey, volume);
        
        // 更新UI显示
        const channel = document.querySelector(`[data-sound="${soundKey}"]`);
        if (channel) {
            const volumeLabel = channel.querySelector('.volume-label');
            volumeLabel.textContent = `${volume}%`;
            
            const volumeFader = channel.querySelector('.volume-fader');
            volumeFader.value = volume;
        }
        
        // 如果音量大于0且音频未播放，则开始播放
        if (normalizedVolume > 0) {
            const isPlaying = window.audioEngine.sounds.get(soundKey)?.isPlaying;
            if (!isPlaying) {
                console.log(`开始播放 ${soundKey}`);
                window.audioEngine.playSound(soundKey);
                this.showNotification(`开始播放 ${this.getSoundDisplayName(soundKey)}`);
            }
        } else {
            // 如果音量为0，停止播放
            const isPlaying = window.audioEngine.sounds.get(soundKey)?.isPlaying;
            if (isPlaying) {
                console.log(`停止播放 ${soundKey}`);
                window.audioEngine.stopSound(soundKey);
            }
        }
        
        // 保存设置
        if (!this.settings.channels[soundKey]) {
            this.settings.channels[soundKey] = {};
        }
        this.settings.channels[soundKey].volume = parseInt(volume);
        this.saveSettings();
    }

    getSoundDisplayName(soundKey) {
        const displayNames = {
            'rain': '雨声',
            'cafe': '咖啡馆',
            'forest': '森林',
            'ocean': '海浪',
            'fire': '篝火',
            'thunder': '雷声',
            'wind': '风声',
            'night': '夜晚虫鸣',
            'river': '溪流',
            'city': '城市',
            'library': '图书馆',
            'rainynight': '雨夜',
            'valley': '山谷回响'
        };
        return displayNames[soundKey] || soundKey;
    }

    toggleMute(soundKey) {
        const channel = document.querySelector(`[data-sound="${soundKey}"]`);
        const muteBtn = channel.querySelector('.mute-btn');
        const volumeFader = channel.querySelector('.volume-fader');
        const isMuted = muteBtn.classList.contains('active');
        
        if (isMuted) {
            // 取消静音
            muteBtn.classList.remove('active');
            muteBtn.textContent = '🔇';
            const savedVolume = this.settings.channels[soundKey]?.volume || 0;
            volumeFader.value = savedVolume;
            this.setChannelVolume(soundKey, savedVolume);
        } else {
            // 静音
            muteBtn.classList.add('active');
            muteBtn.textContent = '🔕';
            volumeFader.value = 0;
            this.setChannelVolume(soundKey, 0);
        }
    }

    applyPreset(presetName) {
        // 清除之前的预设状态
        document.querySelectorAll('.preset-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // 激活当前预设
        const presetBtn = document.querySelector(`[data-preset="${presetName}"]`);
        presetBtn.classList.add('active');
        
        // 应用预设到音频引擎
        window.audioEngine.applyPreset(presetName);
        
        // 更新界面
        this.updateUIFromAudioEngine();
        
        this.settings.activePreset = presetName;
        this.saveSettings();
    }

    updateUIFromAudioEngine() {
        const soundsState = window.audioEngine.getAllSoundsState();
        
        Object.entries(soundsState).forEach(([soundKey, state]) => {
            if (!state) return;
            
            const channel = document.querySelector(`[data-sound="${soundKey}"]`);
            const volumeFader = channel.querySelector('.volume-fader');
            const volumeLabel = channel.querySelector('.volume-label');
            const muteBtn = channel.querySelector('.mute-btn');
            
            // 更新音量推子
            volumeFader.value = state.volume;
            volumeLabel.textContent = `${Math.round(state.volume)}%`;
            
            // 更新通道状态
            if (state.volume > 0) {
                channel.classList.add('active');
                muteBtn.classList.remove('active');
                muteBtn.textContent = '🔇';
            } else {
                channel.classList.remove('active');
                muteBtn.classList.remove('active');
                muteBtn.textContent = '🔇';
            }
        });
    }

    resetAllVolumes() {
        // 主音量归零
        const masterVolumeSlider = document.getElementById('masterVolume');
        if (masterVolumeSlider) {
            masterVolumeSlider.value = 0;
            this.setMasterVolume(0);
        }

        // 所有通道归零
        document.querySelectorAll('.channel').forEach(channel => {
            const soundKey = channel.dataset.sound;
            const volumeFader = channel.querySelector('.volume-fader');
            const volumeLabel = channel.querySelector('.volume-label');
            if (volumeFader) volumeFader.value = 0;
            if (volumeLabel) volumeLabel.textContent = '0%';
            this.setChannelVolume(soundKey, 0);
            channel.classList.remove('active');
        });

        // 保存与提示
        this.showNotification('已将所有音量归零');
        this.saveSettings();
    }

    stopAllSounds() {
        document.querySelectorAll('.channel').forEach(channel => {
            const soundKey = channel.dataset.sound;
            window.audioEngine.stopSound(soundKey);
            channel.classList.remove('active');
        });
    }

    restorePreviousState() {
        // 恢复保存的音量设置
        Object.entries(this.settings.channels).forEach(([soundKey, channelSettings]) => {
            if (channelSettings.volume > 0) {
                const channel = document.querySelector(`[data-sound="${soundKey}"]`);
                const volumeFader = channel.querySelector('.volume-fader');
                volumeFader.value = channelSettings.volume;
                this.setChannelVolume(soundKey, channelSettings.volume);
            }
        });
    }

    handleKeyboard(e) {
        // 数字键1-6：快速调节通道音量
        const soundKeys = ['rain', 'cafe', 'forest', 'ocean', 'whitenoise', 'fire'];
        const keyIndex = parseInt(e.key) - 1;
        
        if (keyIndex >= 0 && keyIndex < soundKeys.length) {
            const soundKey = soundKeys[keyIndex];
            const channel = document.querySelector(`[data-sound="${soundKey}"]`);
            const volumeFader = channel.querySelector('.volume-fader');
            
            if (e.shiftKey) {
                // Shift + 数字：静音/取消静音
                this.toggleMute(soundKey);
            } else {
                // 数字键：设置为50%音量
                volumeFader.value = 50;
                this.setChannelVolume(soundKey, 50);
            }
        }
        
        // F1-F3：预设快捷键
        if (e.key === 'F1') {
            e.preventDefault();
            this.applyPreset('focus');
        } else if (e.key === 'F2') {
            e.preventDefault();
            this.applyPreset('relax');
        } else if (e.key === 'F3') {
            e.preventDefault();
            this.applyPreset('sleep');
        }
    }

    async saveCurrentSettings() {
        await this.saveSettings();
        this.showNotification('设置已保存');
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.local.get(['mixerSettings']);
            if (result.mixerSettings) {
                this.settings = { ...this.settings, ...result.mixerSettings };
            }
        } catch (error) {
            console.error('加载设置失败:', error);
        }
    }

    async saveSettings() {
        try {
            await chrome.storage.local.set({ mixerSettings: this.settings });
        } catch (error) {
            console.error('保存设置失败:', error);
        }
    }

    applySettings() {
        // 应用环境音开关状态
        if (this.settings.ambientEnabled !== undefined) {
            this.isAmbientEnabled = this.settings.ambientEnabled;
            this.updateAmbientToggleUI();
        }
        
        // 应用主音量
        const masterVolumeSlider = document.getElementById('masterVolume');
        masterVolumeSlider.value = this.settings.masterVolume;
        this.setMasterVolume(this.settings.masterVolume);
        
        // 应用通道设置
        Object.entries(this.settings.channels).forEach(([soundKey, channelSettings]) => {
            const channel = document.querySelector(`[data-sound="${soundKey}"]`);
            if (channel && channelSettings.volume !== undefined) {
                const volumeFader = channel.querySelector('.volume-fader');
                volumeFader.value = channelSettings.volume;
                this.setChannelVolume(soundKey, channelSettings.volume);
            }
        });
        
        // 应用活跃预设
        if (this.settings.activePreset) {
            const presetBtn = document.querySelector(`[data-preset="${this.settings.activePreset}"]`);
            if (presetBtn) {
                presetBtn.classList.add('active');
            }
        }
    }

    showNotification(message) {
        // 创建通知元素
        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: linear-gradient(145deg, #00ff88, #00cc66);
            color: #000;
            padding: 8px 16px;
            border-radius: 4px;
            font-size: 12px;
            z-index: 1000;
            box-shadow: 0 4px 12px rgba(0,255,136,0.3);
        `;
        
        document.body.appendChild(notification);
        
        // 3秒后移除
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }

    showError(message) {
        // 清除之前的错误通知
        if (this.errorTimeout) {
            clearTimeout(this.errorTimeout);
        }
        
        // 移除之前的错误通知
        const existingError = document.querySelector('.error-notification');
        if (existingError) {
            existingError.remove();
        }
        
        // 创建错误通知元素
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-notification';
        errorDiv.textContent = message;
        errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #ff4444;
            color: white;
            padding: 12px 20px;
            border-radius: 6px;
            font-size: 14px;
            z-index: 10000;
            box-shadow: 0 4px 12px rgba(255, 68, 68, 0.3);
            animation: slideInRight 0.3s ease-out;
        `;
        
        document.body.appendChild(errorDiv);
        
        // 3秒后自动移除
        this.errorTimeout = setTimeout(() => {
            if (errorDiv.parentNode) {
                errorDiv.style.animation = 'slideOutRight 0.3s ease-in';
                setTimeout(() => {
                    if (errorDiv.parentNode) {
                        errorDiv.remove();
                    }
                }, 300);
            }
        }, 3000);
    }

    getCurrentAudioSettings() {
        const settings = {};
        
        // 获取每个音频通道的当前状态
        Object.keys(window.audioEngine.soundConfigs).forEach(soundKey => {
            const sound = window.audioEngine.sounds.get(soundKey);
            if (sound && sound.audio && sound.gainNode) {
                settings[soundKey] = {
                    volume: sound.gainNode.gain.value,
                    isPlaying: !sound.audio.paused && !sound.audio.ended,
                    isMuted: sound.audio.muted || false
                };
            } else {
                // 如果音频对象不存在，设置默认值
                settings[soundKey] = {
                    volume: 0,
                    isPlaying: false,
                    isMuted: false
                };
            }
        });
        
        return settings;
    }

    toggleAmbientSound() {
        this.isAmbientEnabled = !this.isAmbientEnabled;
        this.settings.ambientEnabled = this.isAmbientEnabled;
        
        // 更新UI
        this.updateAmbientToggleUI();
        
        // 如果关闭环境音，停止所有声音
        if (!this.isAmbientEnabled) {
            this.stopAllSounds();
        } else {
            // 如果开启环境音，恢复之前的音量设置
            Object.entries(this.settings.channels).forEach(([soundKey, channelSettings]) => {
                if (channelSettings.volume > 0) {
                    this.setChannelVolume(soundKey, channelSettings.volume);
                }
            });
        }
        
        // 保存设置
        this.saveSettings();
        
        // 显示通知
        const message = this.isAmbientEnabled ? '环境音已开启' : '环境音已关闭';
        this.showNotification(message);
    }

    updateAmbientToggleUI() {
        const toggleBtn = document.getElementById('ambientToggle');
        if (toggleBtn) {
            if (this.isAmbientEnabled) {
                toggleBtn.classList.add('active');
                toggleBtn.textContent = '关闭环境音';
            } else {
                toggleBtn.classList.remove('active');
                toggleBtn.textContent = '开启环境音';
            }
        }
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    window.mixerController = new MixerController();
});

// 页面卸载时的处理
window.addEventListener('beforeunload', () => {
    // 销毁音频引擎
    if (window.audioEngine) {
        window.audioEngine.destroy();
    }
});