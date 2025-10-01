// Offscreen document for background audio playback
class OffscreenAudioManager {
    constructor() {
        this.audioContext = null;
        this.sounds = new Map();
        this.isEnabled = false;
        this.init();
    }

    async init() {
        console.log('Offscreen audio manager initialized');
        
        // 监听来自background script的消息
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            this.handleMessage(message, sender, sendResponse);
            return true; // 保持消息通道开放
        });

        // 创建音频上下文
        this.createAudioContext();
        
        // 加载初始状态
        await this.loadState();
    }

    createAudioContext() {
        if (!this.audioContext || this.audioContext.state === 'closed') {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            console.log('Audio context created in offscreen document');
        }
    }

    async loadState() {
        try {
            // Offscreen文档无法直接访问chrome.storage API
            // 需要通过background script来获取状态
            console.log('Offscreen document cannot access chrome.storage directly');
            console.log('State will be loaded when background script sends initial data');
        } catch (error) {
            console.error('Failed to load offscreen state:', error);
        }
    }

    async handleMessage(message, sender, sendResponse) {
        try {
            console.log('Offscreen received message:', message.type);
            
            switch (message.type) {
                case 'START_BACKGROUND_AUDIO':
                    this.isEnabled = true;
                    await this.startBackgroundAudio(message.audioSettings);
                    sendResponse({ success: true });
                    break;
                    
                case 'STOP_BACKGROUND_AUDIO':
                    this.isEnabled = false;
                    this.stopBackgroundAudio();
                    sendResponse({ success: true });
                    break;
                    
                case 'UPDATE_BACKGROUND_AUDIO':
                    if (this.isEnabled) {
                        await this.updateBackgroundAudio(message.audioSettings);
                    }
                    sendResponse({ success: true });
                    break;
                    
                case 'PING':
                    sendResponse({ success: true, status: 'alive' });
                    break;
                    
                default:
                    console.log('Unknown message type in offscreen:', message.type);
                    sendResponse({ success: false, error: 'Unknown message type' });
            }
        } catch (error) {
            console.log('Error handling offscreen message:', error.message);
            sendResponse({ success: false, error: error.message });
        }
    }

    async startBackgroundAudio(audioSettings) {
        console.log('Starting background audio with settings:', audioSettings);
        
        this.createAudioContext();
        
        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }

        // 停止现有音频
        this.stopAllSounds();
        
        // 根据设置启动音频
        if (audioSettings) {
            await this.restoreAudioState(audioSettings);
        }
    }

    stopBackgroundAudio() {
        console.log('Stopping background audio');
        this.stopAllSounds();
    }

    async updateBackgroundAudio(audioSettings) {
        if (this.isEnabled) {
            await this.restoreAudioState(audioSettings);
        }
    }

    async restoreAudioState(audioSettings) {
        if (!audioSettings || !this.audioContext) return;

        // 停止现有音频
        this.stopAllSounds();

        // 恢复每个音频通道的状态
        for (const [soundKey, settings] of Object.entries(audioSettings)) {
            if (settings.isPlaying && settings.volume > 0) {
                await this.loadAndPlaySound(soundKey, settings);
            }
        }
    }

    async loadAndPlaySound(soundKey, settings) {
        try {
            const soundConfig = this.getSoundConfig(soundKey);
            if (!soundConfig) return;

            // 创建音频元素
            const audio = new Audio();
            audio.crossOrigin = 'anonymous'; // 允许跨域音频
            audio.loop = true;
            audio.volume = settings.volume;
            
            // 设置音频源，优先使用网络资源，失败时使用本地资源
            audio.src = soundConfig.url;
            
            // 添加错误处理
            audio.onerror = () => {
                console.log(`Failed to load network audio for ${soundKey}, trying local fallback`);
                audio.src = `sounds/${soundKey}.mp3`;
            };
            
            // 创建音频节点
            const source = this.audioContext.createMediaElementSource(audio);
            const gainNode = this.audioContext.createGain();
            
            gainNode.gain.value = settings.volume;
            source.connect(gainNode);
            gainNode.connect(this.audioContext.destination);

            // 存储音频信息
            this.sounds.set(soundKey, {
                audio,
                source,
                gainNode,
                settings
            });

            // 播放音频
            await audio.play();
            console.log(`Background audio started for ${soundKey}`);
            
        } catch (error) {
            console.log(`Failed to load background sound ${soundKey}:`, error.message);
            // 尝试创建静默音频作为备用
            this.createFallbackAudio(soundKey, settings);
        }
    }

    createFallbackAudio(soundKey, settings) {
        try {
            // 创建静默的音频缓冲区
            const buffer = this.audioContext.createBuffer(1, this.audioContext.sampleRate * 2, this.audioContext.sampleRate);
            const source = this.audioContext.createBufferSource();
            const gainNode = this.audioContext.createGain();
            
            source.buffer = buffer;
            source.loop = true;
            gainNode.gain.value = 0; // 静音
            
            source.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            
            this.sounds.set(soundKey, {
                audio: null,
                source,
                gainNode,
                settings
            });
            
            source.start();
            console.log(`Fallback silent audio created for ${soundKey}`);
        } catch (error) {
            console.log(`Failed to create fallback audio for ${soundKey}:`, error.message);
        }
    }

    stopAllSounds() {
        for (const [soundKey, soundData] of this.sounds) {
            try {
                if (soundData.audio) {
                    soundData.audio.pause();
                    soundData.audio.currentTime = 0;
                }
                if (soundData.source) {
                    soundData.source.disconnect();
                    // 对于BufferSource，需要停止
                    if (soundData.source.stop) {
                        soundData.source.stop();
                    }
                }
                if (soundData.gainNode) {
                    soundData.gainNode.disconnect();
                }
            } catch (error) {
                console.log(`Error stopping sound ${soundKey}:`, error.message);
            }
        }
        this.sounds.clear();
        console.log('All background sounds stopped');
    }

    getSoundConfig(soundKey) {
        // 使用在线音频资源作为示例，实际使用时应替换为本地文件
        const soundConfigs = {
            rain: { url: 'sounds/rain.mp3', name: '雨声', fallback: this.createSilentAudio() },
            cafe: { url: 'sounds/cafe.mp3', name: '咖啡馆', fallback: this.createSilentAudio() },
            forest: { url: 'sounds/forest.mp3', name: '森林', fallback: this.createSilentAudio() },
            ocean: { url: 'sounds/ocean.mp3', name: '海浪', fallback: this.createSilentAudio() },
            whitenoise: { url: 'sounds/whitenoise.mp3', name: '白噪音', fallback: this.createSilentAudio() },
            fire: { url: 'sounds/fire.mp3', name: '篝火', fallback: this.createSilentAudio() },
            wind: { url: 'sounds/wind.mp3', name: '风声', fallback: this.createSilentAudio() },
            thunder: { url: 'sounds/thunder.mp3', name: '雷声', fallback: this.createSilentAudio() },
            night: { url: 'sounds/night.mp3', name: '夜晚虫鸣', fallback: this.createSilentAudio() },
            river: { url: 'sounds/river.mp3', name: '溪流', fallback: this.createSilentAudio() },
            city: { url: 'sounds/city.mp3', name: '城市', fallback: this.createSilentAudio() },
            library: { url: 'sounds/library.mp3', name: '图书馆', fallback: this.createSilentAudio() },
            rainynight: { url: 'sounds/rainynight.mp3', name: '雨夜', fallback: this.createSilentAudio() },
            valley: { url: 'sounds/valley.mp3', name: '山谷回响', fallback: this.createSilentAudio() }
        };
        return soundConfigs[soundKey];
    }

    createSilentAudio() {
        // 创建一个静默的音频数据URL作为备用
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const buffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate);
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        return 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
    }
}

// 创建全局实例
const offscreenAudioManager = new OffscreenAudioManager();

// 保持offscreen document活跃
setInterval(() => {
    // 发送心跳给background script
    chrome.runtime.sendMessage({ type: 'OFFSCREEN_HEARTBEAT' }).catch(() => {
        // 忽略错误，可能是background script未准备好
    });
}, 30000); // 每30秒发送一次心跳