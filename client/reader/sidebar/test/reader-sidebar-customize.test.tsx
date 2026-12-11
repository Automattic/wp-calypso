/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { render, screen } from '@testing-library/react';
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
				isReady
				onToggleSectionHidden={ onToggleSectionHidden }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		expect( screen.getByRole( 'group', { name: 'Show in sidebar' } ) ).toBeInTheDocument();

		const socialToggle = screen.getByRole( 'checkbox', { name: 'Social feeds' } );
		const listsToggle = screen.getByRole( 'checkbox', { name: 'Lists' } );
		const tagsToggle = screen.getByRole( 'checkbox', { name: 'Tags' } );

		expect( socialToggle ).toBeChecked();
		expect( listsToggle ).not.toBeChecked();
		expect( tagsToggle ).toBeChecked();

		await user.click( socialToggle );
		expect( onToggleSectionHidden ).toHaveBeenCalledWith( 'social', true );

		await user.click( listsToggle );
		expect( onToggleSectionHidden ).toHaveBeenCalledWith( 'lists', false );
	} );

	it( 'omits Social feeds when reader/social is disabled', async () => {
		const user = userEvent.setup();
		vi.mocked( isEnabled ).mockImplementation( ( feature: string ) => feature !== 'reader/social' );

		render(
			<ReaderSidebarCustomize hiddenSections={ [] } isReady onToggleSectionHidden={ vi.fn() } />
		);

		await user.click( screen.getByRole( 'button', { name: 'Customize sidebar' } ) );

		expect( screen.queryByRole( 'checkbox', { name: 'Social feeds' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'checkbox', { name: 'Lists' } ) ).toBeChecked();
		expect( screen.getByRole( 'checkbox', { name: 'Tags' } ) ).toBeChecked();
	} );
} );
