import storybookDefaultConfig from '@automattic/calypso-storybook';
const config = storybookDefaultConfig();

export default {
	...config,
	staticDirs: [ ...( config.staticDirs ?? [] ), '../static' ],
	core: {
		...config.core,
		disableTelemetry: true,
	},
	addons: [ ...( config.addons ?? [] ), '@storybook/addon-a11y' ],
};
