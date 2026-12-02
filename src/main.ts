import '@playcanvas/web-components';

import { registerScripts } from './register-scripts';
import './starter.css';

// Every file in src/scripts/ becomes available by name in index.html
await registerScripts();
