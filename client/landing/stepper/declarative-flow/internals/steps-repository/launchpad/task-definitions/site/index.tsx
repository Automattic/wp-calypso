import { OnboardActions } from '@automattic/data-stores';
import { Task } from '@automattic/launchpad';
import { replaceProductsInCart } from '@automattic/onboarding';
import { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { goToCheckout } from 'calypso/landing/stepper/utils/checkout';
import { rememberSiteLaunchIntent } from '../../../site-launch/intent';
import { TaskAction, TaskContext } from '../../types';

const getOnboardingCartItems = ( context: TaskContext ) => {
	const { planCartItem, domainCartItem, productCartItems } = context;

	return [ planCartItem, domainCartItem, ...( productCartItems ?? [] ) ].filter(
		Boolean
	) as MinimalRequestCartProduct[];
};

const completeLaunchSiteTask = async ( task: Task, flow: string, context: TaskContext ) => {
	const { site, siteSlug, submit } = context;
	if ( ! site?.ID ) {
		return;
	}

	const onboardingCartItems = getOnboardingCartItems( context );
	const { setPendingAction, setProgressTitle } = dispatch( ONBOARD_STORE ) as OnboardActions;

	setPendingAction( async () => {
		// If user selected products during onboarding, update cart and redirect to checkout
		if ( onboardingCartItems.length ) {
			setProgressTitle( __( 'Directing to checkout' ) );
			await replaceProductsInCart( siteSlug as string, onboardingCartItems );
			rememberSiteLaunchIntent( site.ID );
			goToCheckout( {
				flowName: flow ?? '',
				stepName: 'launchpad',
				siteSlug: siteSlug ?? '',
				destination: `/setup/${ flow }/site-launch?siteSlug=${ siteSlug }`,
				cancelDestination: `/home/${ siteSlug }`,
			} );
			return { goToCheckout: true };
		}

		// Launch the site or blog immediately if no items in cart
		const { launchSite } = dispatch( SITE_STORE );
		setProgressTitle(
			task.id === 'blog_launched' ? __( 'Launching blog' ) : __( 'Launching website' )
		);

		await launchSite( site.ID );
		// Waits for half a second so that the loading screen doesn't flash away too quickly
		await new Promise( ( res ) => setTimeout( res, 500 ) );

		return {
			siteSlug,
			// For the blog onboarding flow.
			isLaunched: true,
			// For the general onboarding flow.
			goToHome: true,
		};
	} );

	submit?.();
};

export const getSiteLaunchedTask: TaskAction = ( task, flow, context ): Task => {
	return {
		...task,
		isLaunchTask: true,
		title: task.title,
		disabled: false,
		actionDispatch: () => completeLaunchSiteTask( task, flow, context ),
		useCalypsoPath: false,
	};
};

export const getBlogLaunchedTask: TaskAction = ( task, flow, context ): Task => {
	return {
		...task,
		isLaunchTask: true,
		title: task.title,
		disabled: false,
		actionDispatch: () => completeLaunchSiteTask( task, flow, context ),
		useCalypsoPath: false,
	};
};

export const actions = {
	site_launched: getSiteLaunchedTask,
	blog_launched: getBlogLaunchedTask,
};
