import { PAYMENT_METHOD_STEP_ID } from '@automattic/composite-checkout';
import { domainProduct, planWithoutDomain } from '../../../test/util';
import { CONTACT_STEP_ID, ORDER_STEP_ID, getStartStepId, hasOrderChoices } from '../step-screens';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

const planRenewal: ResponseCartProduct = {
	...planWithoutDomain,
	is_renewal: true,
	extra: { ...planWithoutDomain.extra, purchaseType: 'renewal' },
};

const storageAddOn: ResponseCartProduct = {
	...planWithoutDomain,
	product_name: 'Space Upgrade',
	product_slug: 'wordpress_com_1gb_space_addon_yearly',
	product_id: 9011,
};

describe( 'hasOrderChoices', () => {
	it( 'is true for a new plan, a domain, or a mix with either', () => {
		expect( hasOrderChoices( [ planWithoutDomain ] ) ).toBe( true );
		expect( hasOrderChoices( [ domainProduct ] ) ).toBe( true );
		expect( hasOrderChoices( [ planRenewal, domainProduct ] ) ).toBe( true );
	} );

	it( 'is false for a renewal or an add-on on its own', () => {
		expect( hasOrderChoices( [ planRenewal ] ) ).toBe( false );
		expect( hasOrderChoices( [ storageAddOn ] ) ).toBe( false );
	} );
} );

describe( 'getStartStepId', () => {
	it( 'opens on the order when there’s something to choose, even with details on file', () => {
		expect(
			getStartStepId( { opensOnOrder: true, hasContactStep: true, isContactDone: true } )
		).toBe( ORDER_STEP_ID );
	} );

	it( 'opens on the details when there’s nothing to choose', () => {
		expect(
			getStartStepId( { opensOnOrder: false, hasContactStep: true, isContactDone: false } )
		).toBe( CONTACT_STEP_ID );
	} );

	it( 'opens on payment when there’s nothing to choose and the details are on file', () => {
		expect(
			getStartStepId( { opensOnOrder: false, hasContactStep: true, isContactDone: true } )
		).toBe( PAYMENT_METHOD_STEP_ID );
		expect(
			getStartStepId( { opensOnOrder: false, hasContactStep: false, isContactDone: false } )
		).toBe( PAYMENT_METHOD_STEP_ID );
	} );
} );
