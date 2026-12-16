import { wpcom } from '../app/provider';

// Mirror the widget build, where API Core and the panel share the host's wpcom instance.
export default {
	get req() {
		return wpcom()?.req;
	},
};
