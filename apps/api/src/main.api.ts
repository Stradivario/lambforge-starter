// Private federation subgraph (lambforge.yaml API_MODE=api). The mode file is
// imported FIRST - it sets the flags before any module reads the environment.
import './modes/api';

export * from './main';
