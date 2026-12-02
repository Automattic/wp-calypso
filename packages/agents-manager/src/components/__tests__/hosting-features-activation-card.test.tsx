import { fireEvent, render, screen } from '@testing-library/react';
import { HostingFeaturesActivationCard } from '../hosting-features-activation-card';
import type { HostingFeaturesSitePreview } from '../hosting-features-activation-card';

const preview: HostingFeaturesSitePreview = {
	currentAddress: 'old.example',
	resultingAddress: 'new.example',
	oldAddressRedirects: true,
};

describe( 'HostingFeaturesActivationCard', () => {
	it( 'requires acknowledgment of the displayed address change before activation', () => {
		const activations: Array< { currentAddress: string; resultingAddress: string } > = [];
		render(
			<HostingFeaturesActivationCard
				preview={ preview }
				phase="review"
				onActivate={ ( addresses ) => activations.push( addresses ) }
			/>
		);

		const activate = screen.getByRole( 'button', { name: 'Activate hosting features' } );
		expect( activate ).toHaveAttribute( 'aria-disabled', 'true' );
		expect( screen.getByText( 'old.example' ) ).toBeVisible();
		expect( screen.getByText( 'new.example' ) ).toBeVisible();

		fireEvent.click(
			screen.getByRole( 'checkbox', {
				name: /primary address will change from old.example to new.example, and the old address will redirect/,
			} )
		);
		fireEvent.click( activate );

		expect( activations ).toEqual( [
			{ currentAddress: 'old.example', resultingAddress: 'new.example' },
		] );
		expect( activate ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'requires a new acknowledgment if the resulting address changes', () => {
		const activations: string[] = [];
		const { rerender } = render(
			<HostingFeaturesActivationCard
				preview={ preview }
				phase="review"
				onActivate={ ( addresses ) => activations.push( addresses.resultingAddress ) }
			/>
		);

		fireEvent.click( screen.getByRole( 'checkbox' ) );
		expect(
			screen.getByRole( 'button', { name: 'Activate hosting features' } )
		).not.toHaveAttribute( 'aria-disabled', 'true' );

		rerender(
			<HostingFeaturesActivationCard
				preview={ { ...preview, resultingAddress: 'different.example' } }
				phase="review"
				onActivate={ ( addresses ) => activations.push( addresses.resultingAddress ) }
			/>
		);

		expect( screen.getByRole( 'button', { name: 'Activate hosting features' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
		expect( activations ).toEqual( [] );
	} );

	it( 'states the address change even when the old address will not redirect', () => {
		const activations: string[] = [];
		render(
			<HostingFeaturesActivationCard
				preview={ { ...preview, oldAddressRedirects: false } }
				phase="review"
				onActivate={ ( addresses ) => activations.push( addresses.resultingAddress ) }
			/>
		);

		fireEvent.click(
			screen.getByRole( 'checkbox', {
				name: /primary address will change from old.example to new.example, and the old address will not redirect/,
			} )
		);
		fireEvent.click( screen.getByRole( 'button', { name: 'Activate hosting features' } ) );

		expect(
			screen.getByText( 'The old address will not redirect to the new address.' )
		).toBeVisible();
		expect( activations ).toEqual( [ 'new.example' ] );
	} );

	it( 'blocks activation while prerequisites remain', () => {
		const activations: string[] = [];
		render(
			<HostingFeaturesActivationCard
				preview={ { ...preview, prerequisites: [ 'Finish site setup' ] } }
				phase="review"
				onActivate={ ( addresses ) => activations.push( addresses.resultingAddress ) }
			/>
		);

		fireEvent.click( screen.getByRole( 'checkbox' ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'Activate hosting features' } ) );

		expect( screen.getByText( 'Finish site setup' ) ).toBeVisible();
		expect( activations ).toEqual( [] );
	} );

	it( 'requires another acknowledgment after the activation phase changes', () => {
		const activations: string[] = [];
		const onActivate = ( addresses: { resultingAddress: string } ) => {
			activations.push( addresses.resultingAddress );
		};
		const { rerender } = render(
			<HostingFeaturesActivationCard preview={ preview } phase="review" onActivate={ onActivate } />
		);

		fireEvent.click( screen.getByRole( 'checkbox' ) );
		rerender(
			<HostingFeaturesActivationCard
				preview={ preview }
				phase="activating"
				onActivate={ onActivate }
			/>
		);
		expect(
			screen.queryByRole( 'button', { name: 'Activate hosting features' } )
		).not.toBeInTheDocument();
		rerender(
			<HostingFeaturesActivationCard preview={ preview } phase="review" onActivate={ onActivate } />
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Activate hosting features' } ) );
		expect( activations ).toEqual( [] );
	} );

	it( 'does not call the host while activation is disabled', () => {
		const activations: string[] = [];
		render(
			<HostingFeaturesActivationCard
				preview={ preview }
				phase="review"
				disabled
				onActivate={ ( addresses ) => activations.push( addresses.resultingAddress ) }
			/>
		);

		fireEvent.click( screen.getByRole( 'checkbox' ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'Activate hosting features' } ) );

		expect( activations ).toEqual( [] );
	} );

	it( 'describes an unchanged address without claiming a redirect', () => {
		const activations: string[] = [];
		render(
			<HostingFeaturesActivationCard
				preview={ { ...preview, resultingAddress: preview.currentAddress } }
				phase="review"
				onActivate={ ( addresses ) => activations.push( addresses.resultingAddress ) }
			/>
		);

		expect( screen.getByText( 'The primary address will stay the same.' ) ).toBeVisible();
		expect(
			screen.getByRole( 'checkbox', { name: /hosting features will be activated for old.example/ } )
		).toBeInTheDocument();
		fireEvent.click( screen.getByRole( 'checkbox' ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'Activate hosting features' } ) );
		expect( activations ).toEqual( [ 'old.example' ] );
	} );
} );
