/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { combineReducers, createStore } from 'redux';
import documentHead from 'calypso/state/document-head/reducer';
import ui from 'calypso/state/ui/reducer';
import UpdateNotice from '../index';

describe( 'UpdateNotice', () => {
	it( 'stays disabled and inert while inactive, then activates and drops focus when cleared', async () => {
		const user = userEvent.setup();
		const onClick = vi.fn();
		const store = createStore( combineReducers( { documentHead, ui } ) );

		const { container, rerender } = render(
			<Provider store={ store }>
				<UpdateNotice count={ 0 } onClick={ onClick } />
			</Provider>
		);

		const button = screen.getByRole( 'button' );
		expect( button ).toBeDisabled();
		expect( container.querySelector( '.reader-update-notice__wrapper' ) ).toHaveAttribute(
			'inert'
		);

		rerender(
			<Provider store={ store }>
				<UpdateNotice count={ 3 } onClick={ onClick } />
			</Provider>
		);
		expect( button ).toBeEnabled();
		expect( container.querySelector( '.reader-update-notice__wrapper' ) ).not.toHaveAttribute(
			'inert'
		);

		await user.click( button );
		expect( onClick ).toHaveBeenCalledTimes( 1 );

		rerender(
			<Provider store={ store }>
				<UpdateNotice count={ 0 } onClick={ onClick } />
			</Provider>
		);
		expect( button ).toBeDisabled();
		expect( button ).not.toHaveFocus();
	} );
} );
