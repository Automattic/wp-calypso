import { recordTracksEvent } from '@automattic/calypso-analytics';
import { isEcommerce } from '@automattic/calypso-products';
import { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import { getPlanCartItem } from 'calypso/lib/cart-values/cart-items';
import { setSignupPlanRecorded } from 'calypso/signup/storageUtils';
import { UnifiedPlansStepProps } from '../unified-plans-step';

export const buildUpgradeFunction = (
	planProps: {
		stepSectionName?: UnifiedPlansStepProps[ 'stepSectionName' ];
		launchSite?: UnifiedPlansStepProps[ 'launchSite' ];
		themeSlugWithRepo?: UnifiedPlansStepProps[ 'themeSlugWithRepo' ];
		flowName: UnifiedPlansStepProps[ 'flowName' ];
		stepName: UnifiedPlansStepProps[ 'stepName' ];
		selectedSite?: UnifiedPlansStepProps[ 'selectedSite' ] | null;
		additionalStepData?: UnifiedPlansStepProps[ 'additionalStepData' ];
		goToNextStep: NonNullable< UnifiedPlansStepProps[ 'goToNextStep' ] >;
		submitSignupStep: NonNullable< UnifiedPlansStepProps[ 'submitSignupStep' ] >;
	},
	cartItems?: MinimalRequestCartProduct[] | null
) => {
	const {
		additionalStepData,
		flowName,
		launchSite,
		selectedSite,
		stepName,
		stepSectionName,
		themeSlugWithRepo,
		goToNextStep,
		submitSignupStep,
	} = planProps;
	const planCartItem = getPlanCartItem( cartItems );

	if ( planCartItem ) {
		recordTracksEvent( 'calypso_signup_plan_select', {
			product_slug: planCartItem.product_slug,
			from_section: stepSectionName ? stepSectionName : 'default',
		} );
	} else {
		recordTracksEvent( 'calypso_signup_free_plan_select', {
			from_section: stepSectionName ? stepSectionName : 'default',
			flow: flowName,
		} );
	}

	setSignupPlanRecorded( flowName );

	const step = {
		stepName,
		stepSectionName,
		cartItems,
		...additionalStepData,
	};

	if ( selectedSite && flowName === 'site-selected' && ! planCartItem ) {
		submitSignupStep( step, { cartItems } );
		goToNextStep();
		return;
	}

	const signupVals = {
		cartItems,
		...( themeSlugWithRepo && { themeSlugWithRepo } ),
		...( launchSite && { comingSoon: 0 } ),
	};

	if ( planCartItem && isEcommerce( planCartItem ) ) {
		signupVals.themeSlugWithRepo = 'pub/twentytwentytwo';
	}
	submitSignupStep( step, signupVals );
	goToNextStep();
};
