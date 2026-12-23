import storybookDefaultConfig from '@automattic/calypso-storybook/vite';
const config = storybookDefaultConfig();

export default {
	...config,
	addons: [ ...( config.addons ?? [] ), '@storybook/addon-a11y' ],
};
