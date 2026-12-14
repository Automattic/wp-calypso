/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - the flow test helpers are untyped
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { runFlowNavigation } from 'calypso/landing/stepper/declarative-flow/test/helpers';
import {
	getAnonymousPreview,
	rememberAnonymousPreview,
} from 'calypso/landing/stepper/utils/anonymous-preview';
import anonymousPreviewFlow from '../anonymous-preview';

const PREVIEW = {
	blogId: 123,
	siteUrl: 'https://example.wpcomstaging.com',
	status: 'ready',
	previewUrl: 'https://example.wpcomstaging.com/?share=abc',
	expiresAt: '2027-01-13T10:00:00Z',
	claimUrl: '/setup/claim-preview?site=123#claim=secret',
};

describe( 'Anonymous preview flow', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		rememberAnonymousPreview( null );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'needs no account for either step', () => {
		const steps = anonymousPreviewFlow.initialize();

		expect( steps.map( ( step ) => step.slug ) ).toEqual( [
			STEPS.ANONYMOUS_PREVIEW_PROMPT.slug,
			STEPS.ANONYMOUS_PREVIEW.slug,
		] );
		expect( steps.some( ( step ) => step.requiresLoggedInUser ) ).toBe( false );
	} );

	it( 'shows the new preview, keeping it in memory only', () => {
		const destination = runFlowNavigation( anonymousPreviewFlow, {
			from: STEPS.ANONYMOUS_PREVIEW_PROMPT,
			dependencies: { preview: PREVIEW, prompt: 'A bakery in Lisbon' },
		} );

		expect( destination ).toMatchDestination( { step: STEPS.ANONYMOUS_PREVIEW } );
		expect( destination.query.toString() ).toBe( '' );
		expect( getAnonymousPreview() ).toEqual( { preview: PREVIEW, prompt: 'A bakery in Lisbon' } );
	} );

	it( 'opens the claim link to keep the site', () => {
		runFlowNavigation( anonymousPreviewFlow, {
			from: STEPS.ANONYMOUS_PREVIEW,
			dependencies: { action: 'keep', claimUrl: PREVIEW.claimUrl },
		} );

		expect( browserLocation.assign ).toHaveBeenCalledWith( PREVIEW.claimUrl );
	} );

	it( 'starts again when the tab has no preview', () => {
		const destination = runFlowNavigation( anonymousPreviewFlow, {
			from: STEPS.ANONYMOUS_PREVIEW,
			dependencies: { action: 'restart' },
		} );

		expect( destination ).toMatchDestination( { step: STEPS.ANONYMOUS_PREVIEW_PROMPT } );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
