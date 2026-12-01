// Public WebSocket subscriptions server (lambforge.yaml API_MODE=subscriptions).
// The mode file is imported FIRST - it sets the flags before any module
// reads the environment.
import './modes/subscriptions';

export * from './main';
