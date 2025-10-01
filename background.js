// 后台音频管理器
class BackgroundAudioManager {
    constructor() {
        this.isEnabled = false;
        this.audioSettings = null;
        this.offscreenDocumentId = null;
        this.init();
    }

    async init() {
        // 监听来自popup的消息
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            this.handleMessage(message, sender, sendResponse);
            return true; // 保持消息通道开放
        });

        // 监听存储变化
        chrome.storage.onChanged.addListener((changes, namespace) => {
            if (namespace === 'local') {
                this.handleStorageChange(changes);
            }
        });

        // 加载初始状态
        await this.loadState();
        
        // 如果启用了全局播放，创建offscreen document
        if (this.isEnabled) {
            await this.ensureOffscreenDocument();
        }
    }

    async loadState() {
        try {
            const result = await chrome.storage.local.get(['globalPlaybackEnabled', 'audioSettings']);
            this.isEnabled = result.globalPlaybackEnabled || false;
            this.audioSettings = result.audioSettings || null;
            
            console.log('Background audio manager loaded:', { 
                enabled: this.isEnabled, 
                hasSettings: !!this.audioSettings 
            });
        } catch (error) {
            console.error('Failed to load background state:', error);
        }
    }

    handleMessage(message, sender, sendResponse) {
        try {
            switch (message.type) {
                case 'UPDATE_AUDIO_SETTINGS':
                    this.updateAudioSettings(message.settings);
                    if (this.isEnabled) {
                        this.updateOffscreenAudio().then(() => {
                            sendResponse({ success: true });
                        }).catch(error => {
                            console.log('Update audio settings failed:', error.message);
                            sendResponse({ success: false, error: error.message });
                        });
                        return true;
                    }
                    sendResponse({ success: true });
                    break;
                    
                case 'PING':
                    sendResponse({ status: 'alive', enabled: this.isEnabled });
                    break;
                    
                case 'OFFSCREEN_HEARTBEAT':
                    // 处理来自offscreen document的心跳消息
                    console.log('Received heartbeat from offscreen document');
                    sendResponse({ success: true });
                    break;
                    
                default:
                    sendResponse({ success: false, error: 'Unknown message type' });
            }
        } catch (error) {
            console.log('Error handling message:', error.message);
            sendResponse({ success: false, error: error.message });
        }
    }

    handleStorageChange(changes) {
        if (changes.globalPlaybackEnabled) {
            this.isEnabled = changes.globalPlaybackEnabled.newValue;
            if (this.isEnabled) {
                this.ensureOffscreenDocument();
            } else {
                this.stopAllAudio();
            }
        }
        
        if (changes.audioSettings) {
            this.audioSettings = changes.audioSettings.newValue;
            if (this.isEnabled) {
                this.updateOffscreenAudio();
            }
        }
    }

    updateAudioSettings(settings) {
        this.audioSettings = settings;
        if (this.isEnabled) {
            this.updateOffscreenAudio();
        }
        console.log('Audio settings updated in background');
    }

    async ensureOffscreenDocument() {
        try {
            // 检查是否已经存在offscreen document
            const existingContexts = await chrome.runtime.getContexts({
                contextTypes: ['OFFSCREEN_DOCUMENT']
            });

            if (existingContexts.length > 0) {
                console.log('Offscreen document already exists');
                return;
            }

            // 创建offscreen document
            await chrome.offscreen.createDocument({
                url: 'offscreen.html',
                reasons: ['AUDIO_PLAYBACK'],
                justification: 'Playing background ambient sounds'
            });

            console.log('Offscreen document created');
            
            // 等待一小段时间确保offscreen document完全初始化
            await new Promise(resolve => setTimeout(resolve, 100));
            
            // 发送初始状态到offscreen document
            try {
                await chrome.runtime.sendMessage({
                    type: 'INIT_OFFSCREEN_STATE',
                    isEnabled: this.isEnabled,
                    audioSettings: this.audioSettings
                });
                console.log('Initial state sent to offscreen document');
            } catch (error) {
                console.log('Failed to send initial state to offscreen document:', error.message);
            }
        } catch (error) {
            console.log('Failed to ensure offscreen document:', error.message);
        }
    }

    async startOffscreenAudio() {
        try {
            // 确保offscreen document存在
            await this.ensureOffscreenDocument();
            
            await chrome.runtime.sendMessage({
                type: 'START_BACKGROUND_AUDIO',
                audioSettings: this.audioSettings
            });
        } catch (error) {
            console.log('Failed to start offscreen audio:', error.message);
        }
    }

    async updateOffscreenAudio() {
        try {
            // 确保offscreen document存在
            await this.ensureOffscreenDocument();
            
            await chrome.runtime.sendMessage({
                type: 'UPDATE_BACKGROUND_AUDIO',
                audioSettings: this.audioSettings
            });
        } catch (error) {
            console.log('Failed to update offscreen audio:', error.message);
        }
    }

    async stopAllAudio() {
        try {
            // 确保offscreen document存在
            await this.ensureOffscreenDocument();
            
            // 停止offscreen document中的音频
            await chrome.runtime.sendMessage({
                type: 'STOP_BACKGROUND_AUDIO'
            });
        } catch (error) {
            console.log('Failed to stop offscreen audio:', error.message);
        }
        
        console.log('All background audio stopped');
    }
}

// 创建全局实例
const backgroundAudioManager = new BackgroundAudioManager();

// 保持service worker活跃
chrome.runtime.onStartup.addListener(() => {
    console.log('环境音混音台后台服务启动');
});

chrome.runtime.onInstalled.addListener(() => {
    console.log('环境音混音台安装完成');
});