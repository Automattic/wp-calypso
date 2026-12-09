/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, test } from 'vitest';
import {
	getOffersPrototypeState,
	offersPrototypeActions,
	resetOffersPrototypeStoreForTests,
} from '../store';
import { formatTimeLeft, getTimeParts } from '../utils';

describe( 'offers prototype store', () => {
	beforeEach( () => {
		window.localStorage.clear();
		resetOffersPrototypeStoreForTests();
	} );

	test( 'starts as a brand-new visitor with every surface on but the splash', () => {
		const state = getOffersPrototypeState();
		expect( state.surfaces ).toEqual( {
			home: true,
			offersPage: true,
			notification: true,
			splash: false,
		} );
		expect( state.splashSeen ).toBe( false );
		expect( state.notificationSeen ).toBe( false );
	} );

	test( 'picking an offer by hand takes over and shows the splash again with it', () => {
		offersPrototypeActions.setSurface( 'splash', true );
		offersPrototypeActions.replaySplash();
		offersPrototypeActions.closeDialog();
		expect( getOffersPrototypeState().splashSeen ).toBe( true );
		expect( getOffersPrototypeState().relevantOnly ).toBe( true );

		offersPrototypeActions.setFeaturedOffer( 'free-domain' );
		const state = getOffersPrototypeState();
		expect( state.featuredOfferId ).toBe( 'free-domain' );
		expect( state.relevantOnly ).toBe( false );
		expect( state.splashSeen ).toBe( false );
		expect( state.dialogSource ).toBe( 'splash' );
	} );

	test( 'picking an offer does not open a splash that is switched off', () => {
		offersPrototypeActions.setSurface( 'splash', false );
		offersPrototypeActions.setFeaturedOffer( 'free-domain' );
		expect( getOffersPrototypeState().dialogSource ).toBeNull();
	} );

	test( 'marks the splash seen when its dialog closes, but not other dialogs', () => {
		offersPrototypeActions.openDialog( 'notification' );
		offersPrototypeActions.closeDialog();
		expect( getOffersPrototypeState().splashSeen ).toBe( false );

		offersPrototypeActions.replaySplash();
		expect( getOffersPrototypeState().dialogSource ).toBe( 'splash' );
		offersPrototypeActions.closeDialog();
		expect( getOffersPrototypeState().splashSeen ).toBe( true );
	} );

	test( 'marks the splash seen when the auto-opened one is closed', () => {
		// Nothing was opened by hand, so `dialogSource` is null: this is the first-visit splash.
		expect( getOffersPrototypeState().dialogSource ).toBeNull();
		offersPrototypeActions.closeDialog();
		expect( getOffersPrototypeState().splashSeen ).toBe( true );
	} );

	test( 'lights the bell again after it was seen or dismissed', () => {
		offersPrototypeActions.dismissNotification();
		expect( getOffersPrototypeState() ).toMatchObject( {
			notificationSeen: true,
			notificationDismissed: true,
		} );
		offersPrototypeActions.relightNotification();
		expect( getOffersPrototypeState() ).toMatchObject( {
			notificationSeen: false,
			notificationDismissed: false,
		} );
	} );

	test( 'can end the featured offer right now', () => {
		offersPrototypeActions.setFeaturedDeadlineIn( 0 );
		const { featuredOfferId, deadlines } = getOffersPrototypeState();
		expect( deadlines[ featuredOfferId ] ).toBeLessThanOrEqual( Date.now() );
	} );

	test( 'keeps its settings across a reload but never reopens a dialog', () => {
		offersPrototypeActions.setSurface( 'splash', false );
		offersPrototypeActions.openDialog( 'notification' );
		resetOffersPrototypeStoreForTests();

		const state = getOffersPrototypeState();
		expect( state.surfaces.splash ).toBe( false );
		expect( state.dialogSource ).toBeNull();
	} );

	test( 'replays the splash on every load only when asked to', () => {
		offersPrototypeActions.replaySplash();
		offersPrototypeActions.closeDialog();
		resetOffersPrototypeStoreForTests();
		expect( getOffersPrototypeState().splashSeen ).toBe( true );

		offersPrototypeActions.setSplashEveryLoad( true );
		offersPrototypeActions.closeDialog();
		offersPrototypeActions.replaySplash();
		offersPrototypeActions.closeDialog();
		expect( getOffersPrototypeState().splashSeen ).toBe( true );
		resetOffersPrototypeStoreForTests();
		expect( getOffersPrototypeState().splashSeen ).toBe( false );
	} );

	test( 'resets everything', () => {
		offersPrototypeActions.setSurface( 'home', false );
		offersPrototypeActions.dismissBanner();
		offersPrototypeActions.resetAll();
		expect( getOffersPrototypeState() ).toMatchObject( {
			surfaces: { home: true },
			bannerDismissed: false,
		} );
	} );
} );

describe( 'countdown helpers', () => {
	test( 'splits a duration into parts', () => {
		const ms = ( ( 1 * 24 + 2 ) * 3600 + 3 * 60 + 4 ) * 1000;
		expect( getTimeParts( ms ) ).toEqual( {
			days: 1,
			hours: 2,
			minutes: 3,
			seconds: 4,
			isExpired: false,
		} );
	} );

	test( 'never goes negative', () => {
		expect( getTimeParts( -5000 ) ).toMatchObject( { seconds: 0, isExpired: true } );
		expect( formatTimeLeft( getTimeParts( -5000 ) ) ).toBe( 'Ended' );
	} );

	test( 'reads naturally at each scale', () => {
		expect( formatTimeLeft( getTimeParts( 3 * 86400 * 1000 ) ) ).toBe( '3 days left' );
		expect( formatTimeLeft( getTimeParts( ( 3600 * 5 + 60 * 7 ) * 1000 ) ) ).toBe( '5h 7m left' );
		expect( formatTimeLeft( getTimeParts( 30 * 1000 ) ) ).toBe( '1m left' );
	} );
} );
