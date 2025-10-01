class AudioEngine {
    constructor() {
        this.audioContext = null;
        this.masterGain = null;
        this.sounds = new Map();
        this.isInitialized = false;
        this.masterVolume = 0.7;
        
        // 音频源配置
        this.soundConfigs = {
            rain: {
                name: '雨声',
                url: 'sounds/rain.mp3',
                loop: true,
                defaultVolume: 0.6
            },
            cafe: {
                name: '咖啡馆',
                url: 'sounds/cafe.mp3',
                loop: true,
                defaultVolume: 0.5
            },
            forest: {
                name: '森林',
                url: 'sounds/forest.mp3',
                loop: true,
                defaultVolume: 0.7
            },
            ocean: {
                name: '海浪',
                url: 'sounds/ocean.mp3',
                loop: true,
                defaultVolume: 0.6
            },
            whitenoise: {
                name: '白噪音',
                url: 'sounds/whitenoise.mp3',
                loop: true,
                defaultVolume: 0.4
            },
            fire: {
                name: '篝火',
                url: 'sounds/fire.mp3',
                loop: true,
                defaultVolume: 0.5
            },
            wind: {
                name: '风声',
                url: 'sounds/wind.mp3',
                loop: true,
                defaultVolume: 0.5
            },
            thunder: {
                name: '雷声',
                url: 'sounds/thunder.mp3',
                loop: true,
                defaultVolume: 0.5
            },
            night: {
                name: '夜晚虫鸣',
                url: 'sounds/night.mp3',
                loop: true,
                defaultVolume: 0.4
            },
            river: {
                name: '溪流',
                url: 'sounds/river.mp3',
                loop: true,
                defaultVolume: 0.6
            },
            city: {
                name: '城市',
                url: 'sounds/city.mp3',
                loop: true,
                defaultVolume: 0.3
            },
            library: {
                name: '图书馆',
                url: 'sounds/library.mp3',
                loop: true,
                defaultVolume: 0.25
            },
            rainynight: {
                name: '雨夜',
                url: 'sounds/rainynight.mp3',
                loop: true,
                defaultVolume: 0.6
            },
            valley: {
                name: '山谷回响',
                url: 'sounds/valley.mp3',
                loop: true,
                defaultVolume: 0.5
            }
        };
    }

    async initialize() {
        if (this.isInitialized) return;

        try {
            // 创建音频上下文
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            
            // 创建主音量控制
            this.masterGain = this.audioContext.createGain();
            this.masterGain.connect(this.audioContext.destination);
            this.masterGain.gain.value = this.masterVolume;

            // 初始化所有音频源
            await this.loadAllSounds();
            
            this.isInitialized = true;
            console.log('音频引擎初始化成功');
        } catch (error) {
            console.error('音频引擎初始化失败:', error);
            throw error;
        }
    }

    async loadAllSounds() {
        const loadPromises = Object.entries(this.soundConfigs).map(([key, config]) => 
            this.loadSound(key, config)
        );
        
        await Promise.all(loadPromises);
    }

    async loadSound(soundKey, config) {
        try {
            console.log(`正在加载音频: ${config.name}`);
            
            // 创建音频元素
            const audio = new Audio();
            audio.crossOrigin = 'anonymous';
            audio.preload = 'auto';
            audio.loop = config.loop;
            
            // 创建音频节点
            const source = this.audioContext.createMediaElementSource(audio);
            const gainNode = this.audioContext.createGain();
            
            // 连接音频节点
            source.connect(gainNode);
            gainNode.connect(this.masterGain);
            
            // 设置初始音量
            gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
            
            const soundData = {
                audio: audio,
                source: source,
                gainNode: gainNode,
                config: config,
                isPlaying: false,
                isMuted: false
            };

            // 设置音频源
            audio.src = config.url;
            
            // 等待音频加载完成或超时
            await Promise.race([
                new Promise((resolve, reject) => {
                    audio.addEventListener('canplaythrough', resolve, { once: true });
                    audio.addEventListener('error', (e) => {
                        console.log(`音频文件 ${config.name} 加载失败`);
                        reject(e);
                    }, { once: true });
                    audio.load();
                }),
                new Promise((_, reject) => {
                    setTimeout(() => reject(new Error('加载超时')), 5000);
                })
            ]);

            this.sounds.set(soundKey, soundData);
            console.log(`音频 ${config.name} 加载成功`);
        } catch (error) {
            // 减少冗余的错误日志输出，避免在扩展程序错误页面显示过多信息
            console.log(`音频 ${config.name} 加载失败，使用静默音频替代`);
            // 创建静默音频作为备用
            this.createSilentAudio(soundKey, config);
        }
    }

    createSilentAudio(soundKey, config) {
        // 创建静默音频缓冲区 - 生成白噪音作为测试音频
        // 增加缓冲区长度到10秒，确保循环播放更流畅
        const bufferLength = this.audioContext.sampleRate * 10; // 10秒
        const buffer = this.audioContext.createBuffer(2, bufferLength, this.audioContext.sampleRate);
        
        // 生成白噪音
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
            const channelData = buffer.getChannelData(channel);
            for (let i = 0; i < channelData.length; i++) {
                channelData[i] = (Math.random() * 2 - 1) * 0.05; // 更低音量的白噪音
            }
        }
        
        const soundData = {
            buffer: buffer,
            gainNode: this.audioContext.createGain(),
            highpassFilter: this.audioContext.createBiquadFilter(),
            lowpassFilter: this.audioContext.createBiquadFilter(),
            source: null,
            isPlaying: false,
            volume: config.defaultVolume || 0.5,
            config: config,
            isSilent: true
        };

        // 设置滤波器
        soundData.highpassFilter.type = 'highpass';
        soundData.highpassFilter.frequency.value = 200;
        soundData.lowpassFilter.type = 'lowpass';
        soundData.lowpassFilter.frequency.value = 8000;

        // 连接节点
        soundData.highpassFilter.connect(soundData.lowpassFilter);
        soundData.lowpassFilter.connect(soundData.gainNode);
        soundData.gainNode.connect(this.masterGain);
        soundData.gainNode.gain.value = soundData.volume;

        this.sounds.set(soundKey, soundData);
        console.log(`创建静默音频: ${config.name} (使用白噪音)`);
    }

    async resumeAudioContext() {
        if (this.audioContext && this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }
    }

    async playSound(soundKey) {
        await this.resumeAudioContext();
        
        const soundData = this.sounds.get(soundKey);
        if (!soundData) {
            console.error(`音频 ${soundKey} 不存在`);
            return;
        }
        
        if (soundData.isPlaying) {
            console.log(`音频 ${soundKey} 已在播放中`);
            return;
        }

        try {
            if (soundData.isSilent) {
                // 播放静默音频（白噪音）
                soundData.source = this.audioContext.createBufferSource();
                soundData.source.buffer = soundData.buffer;
                soundData.source.loop = true; // 确保循环播放
                soundData.source.connect(soundData.highpassFilter);
                
                // 添加音频结束事件监听器，以防万一循环失败时重新启动
                soundData.source.onended = () => {
                    if (soundData.isPlaying) {
                        console.log(`重新启动循环播放: ${soundData.config.name}`);
                        setTimeout(() => {
                            if (soundData.isPlaying) {
                                this.playSound(soundKey);
                            }
                        }, 100);
                    }
                };
                
                soundData.source.start();
                soundData.isPlaying = true;
                console.log(`开始播放静默音频: ${soundData.config.name}`);
            } else {
                // 播放真实音频
                if (!soundData.source) {
                    soundData.source = this.audioContext.createMediaElementSource(soundData.audio);
                    soundData.source.connect(soundData.highpassFilter);
                }
                
                // 设置真实音频循环播放
                soundData.audio.loop = true;
                await soundData.audio.play();
                soundData.isPlaying = true;
                console.log(`开始播放: ${soundData.config.name}`);
            }
        } catch (error) {
            console.error(`播放 ${soundData.config.name} 失败:`, error);
        }
    }

    stopSound(soundKey) {
        const soundData = this.sounds.get(soundKey);
        if (!soundData || !soundData.isPlaying) return;

        try {
            if (soundData.isSilent) {
                if (soundData.source) {
                    soundData.source.stop();
                    soundData.source = null;
                }
            } else {
                soundData.audio.pause();
                soundData.audio.currentTime = 0;
            }
            
            soundData.isPlaying = false;
            console.log(`停止播放: ${soundData.config.name}`);
        } catch (error) {
            console.error(`停止 ${soundData.config.name} 失败:`, error);
        }
    }

    setVolume(soundKey, volume) {
        const soundData = this.sounds.get(soundKey);
        if (!soundData) return;

        // 音量范围 0-1
        const normalizedVolume = Math.max(0, Math.min(1, volume / 100));
        soundData.volume = normalizedVolume;
        
        // 使用平滑过渡
        if (soundData.gainNode) {
            soundData.gainNode.gain.setTargetAtTime(
                normalizedVolume, 
                this.audioContext.currentTime, 
                0.1
            );
        }
    }

    setMasterVolume(volume) {
        this.masterVolume = Math.max(0, Math.min(1, volume / 100));
        
        if (this.masterGain) {
            this.masterGain.gain.setTargetAtTime(
                this.masterVolume,
                this.audioContext.currentTime,
                0.1
            );
        }
    }

    setHighpassFilter(soundKey, frequency) {
        const soundData = this.sounds.get(soundKey);
        if (!soundData || !soundData.highpassFilter) return;

        // 频率范围 20Hz - 2000Hz
        const normalizedFreq = Math.max(20, Math.min(2000, frequency));
        soundData.highpassFilter.frequency.setTargetAtTime(
            normalizedFreq,
            this.audioContext.currentTime,
            0.1
        );
    }

    setLowpassFilter(soundKey, frequency) {
        const soundData = this.sounds.get(soundKey);
        if (!soundData || !soundData.lowpassFilter) return;

        // 频率范围 1000Hz - 20000Hz
        const normalizedFreq = Math.max(1000, Math.min(20000, frequency));
        soundData.lowpassFilter.frequency.setTargetAtTime(
            normalizedFreq,
            this.audioContext.currentTime,
            0.1
        );
    }

    getSoundState(soundKey) {
        const soundData = this.sounds.get(soundKey);
        if (!soundData) return null;

        return {
            isPlaying: soundData.isPlaying,
            volume: soundData.volume * 100,
            name: soundData.config.name
        };
    }

    getAllSoundsState() {
        const state = {};
        for (const [key, soundData] of this.sounds) {
            state[key] = this.getSoundState(key);
        }
        return state;
    }

    // 预设模式
    applyPreset(presetName) {
        const presets = {
            focus: {
                rain: 30,
                cafe: 20,
                whitenoise: 40,
                forest: 0,
                ocean: 0,
                fire: 0
            },
            relax: {
                rain: 50,
                cafe: 0,
                whitenoise: 0,
                forest: 40,
                ocean: 30,
                fire: 20
            },
            sleep: {
                rain: 60,
                cafe: 0,
                whitenoise: 30,
                forest: 0,
                ocean: 40,
                fire: 0
            },
            city: {
                city: 50,
                cafe: 25,
                wind: 10,
                whitenoise: 10,
                rain: 0,
                thunder: 0,
                forest: 0,
                ocean: 0,
                fire: 0,
                night: 0,
                river: 0,
                valley: 0
            },
            library: {
                library: 40,
                whitenoise: 10,
                wind: 5,
                rain: 0,
                cafe: 0,
                forest: 0,
                ocean: 0,
                fire: 0,
                thunder: 0,
                night: 0,
                river: 0,
                valley: 0
            },
            rainynight: {
                rain: 60,
                thunder: 30,
                night: 25,
                wind: 10,
                river: 0,
                cafe: 0,
                forest: 0,
                ocean: 0,
                fire: 0,
                whitenoise: 0,
                city: 0,
                library: 0,
                valley: 0
            },
            valley: {
                valley: 50,
                river: 30,
                wind: 25,
                forest: 20,
                whitenoise: 0,
                rain: 0,
                cafe: 0,
                ocean: 0,
                fire: 0,
                thunder: 0,
                night: 0,
                city: 0,
                library: 0
            }
        };

        const preset = presets[presetName];
        if (!preset) return;

        // 应用预设音量
        Object.entries(preset).forEach(([soundKey, volume]) => {
            if (volume > 0) {
                this.playSound(soundKey);
                this.setVolume(soundKey, volume);
            } else {
                this.stopSound(soundKey);
                this.setVolume(soundKey, 0);
            }
        });
    }

    // 清理资源
    destroy() {
        // 停止所有音频
        for (const [key] of this.sounds) {
            this.stopSound(key);
        }

        // 关闭音频上下文
        if (this.audioContext) {
            this.audioContext.close();
        }

        this.sounds.clear();
        this.isInitialized = false;
    }
}

// 导出全局实例
window.audioEngine = new AudioEngine();