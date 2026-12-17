/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ReaderSidebarCustomize } from '../reader-sidebar-customize';

vi.mock( '@automattic/calypso-config', () => {
	const config = vi.fn();
	const isEnabledMock = vi.fn( () => true );
	return {
		__esModule: true,
		default: Object.assign( config, { isEnabled: isEnabledMock } ),
		isEnabled: isEnabledMock,
	};
} );

describe( 'ReaderSidebarCustomize', () => {
	afterEach( () => {
		vi.clearAllMocks();
		vi.mocked( isEnabled ).mockImplementation( () => true );
	} );

	it( 'opens a labeled customize menu and toggles section visibility on and off', async () => {
		const user = userEvent.setup();
		const onToggleSectionHidden = vi.fn();

		render(
			<ReaderSidebarCustomize
				hiddenSections={ [ 'lists' ] }
				canEdit
				onToggleSectionHidden={ onToggleSectionHidden }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		const group = screen.getByRole( 'group', { name: 'Show in sidebar' } );
		const socialToggle = within( group ).getByRole( 'checkbox', { name: 'Social feeds' } );
		const listsToggle = within( group ).getByRole( 'checkbox', { name: 'Lists' } );
		const tagsToggle = within( group ).getByRole( 'checkbox', { name: 'Tags' } );

		expect( socialToggle ).toBeChecked();
		expect( listsToggle ).not.toBeChecked();
		expect( tagsToggle ).toBeChecked();

		await user.click( socialToggle );
		expect( onToggleSectionHidden ).toHaveBeenCalledWith( 'social', true );

		await user.click( listsToggle );
		expect( onToggleSectionHidden ).toHaveBeenCalledWith( 'lists', false );
	} );

	it( 'shows the current choice but blocks changes while canEdit is false', async () => {
		const user = userEvent.setup();

		render(
			<ReaderSidebarCustomize
				hiddenSections={ [ 'lists' ] }
				canEdit={ false }
				onToggleSectionHidden={ vi.fn() }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		expect( screen.getByRole( 'checkbox', { name: 'Lists' } ) ).toBeDisabled();
		expect( screen.getByRole( 'checkbox', { name: 'Lists' } ) ).not.toBeChecked();
		expect( screen.getByRole( 'checkbox', { name: 'Tags' } ) ).toBeDisabled();
	} );

	it( 'omits Social feeds when reader/social is disabled', async () => {
		const user = userEvent.setup();
		vi.mocked( isEnabled ).mockImplementation( ( feature: string ) => feature !== 'reader/social' );

		render(
			<ReaderSidebarCustomize hiddenSections={ [] } canEdit onToggleSectionHidden={ vi.fn() } />
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		expect( screen.queryByRole( 'checkbox', { name: 'Social feeds' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'checkbox', { name: 'Lists' } ) ).toBeChecked();
		expect( screen.getByRole( 'checkbox', { name: 'Tags' } ) ).toBeChecked();
	} );
} );
