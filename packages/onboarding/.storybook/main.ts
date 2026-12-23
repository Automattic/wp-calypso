import storybookDefaultConfig from '@automattic/calypso-storybook/vite';
const config = storybookDefaultConfig();

export default {
	...config,
	core: {
		...config.core,
		disableTelemetry: true,
	},
	addons: [ ...( config.addons ?? [] ), '@storybook/addon-a11y' ],
};
