import './config';
import { launchEmbeddedHelpCenter, recordEntryClick } from './embed-launcher';
import { registerHelpCenterEntryPoint } from './gutenberg-entry-point';

launchEmbeddedHelpCenter();
registerHelpCenterEntryPoint( { onToggle: recordEntryClick } );
