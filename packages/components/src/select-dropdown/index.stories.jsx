import SelectDropdown from '.';

export default {
	component: SelectDropdown,
	title: 'Unaudited/SelectDropdown',
	// Storybook's docgen doesn't read `propTypes` or `defaultProps`, so the props are described here.
	argTypes: {
		id: { control: 'text', table: { type: { summary: 'string' } } },
		selectedText: { control: 'text', table: { type: { summary: 'string' } } },
		selectedIcon: { control: false, table: { type: { summary: 'element' } } },
		selectedCount: { control: 'number', table: { type: { summary: 'number' } } },
		selectedSecondaryIcon: { control: false, table: { type: { summary: 'element' } } },
		positionSelectedSecondaryIconOnRight: {
			control: 'boolean',
			table: { type: { summary: 'bool' } },
		},
		style: {
			control: 'object',
			table: { type: { summary: 'object' }, defaultValue: { summary: '{}' } },
		},
		focusSibling: { control: false, table: { type: { summary: 'func' } } },
		tabIndex: { control: 'number', table: { type: { summary: 'number' } } },
		showSelectedOption: {
			control: 'boolean',
			table: { type: { summary: 'bool' }, defaultValue: { summary: 'true' } },
		},
		children: { control: false, table: { type: { summary: 'node' } } },
		options: {
			table: {
				type: {
					summary: 'array',
					detail:
						'Array< { value: string; label: string | node; path?: string; icon?: element; secondaryIcon?: element; count?: number } | { label: string | node; isLabel: true } | null | false >',
				},
				defaultValue: { summary: '[]' },
			},
		},
		onSelect: { table: { type: { summary: 'func' }, defaultValue: { summary: 'noop' } } },
		onToggle: { table: { type: { summary: 'func' }, defaultValue: { summary: 'noop' } } },
	},
};

const Template = ( args ) => {
	return <SelectDropdown { ...args } />;
};

export const Default = Template.bind( {} );
Default.args = {
	ariaLabel: 'select-dropdown-aria-label',
	className: 'select-dropdown',
	compact: false,
	disabled: false,
	isLoading: false,
	// eslint-disable-next-line no-console
	onToggle: () => console.log( 'Toggled' ),
	onSelect: ( { label } ) => {
		// eslint-disable-next-line no-console
		console.log( `${ label } Dropdown item selected` );
	},
	initialSelected: 'pikachu',
	options: [
		{ value: 'pikachu', label: 'Pikachu' },
		{ value: 'charmander', label: 'Charmander' },
		{ value: 'bulbasaur', label: 'Bulbasaur' },
	],
};
