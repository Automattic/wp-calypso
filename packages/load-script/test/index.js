// @vitest-environment jsdom

import { vi } from 'vitest';
import { JQUERY_URL, loadjQueryDependentScript, loadScript } from '../src';
import {
	executeCallbacks,
	getCallbacksMap,
	removeAllScriptCallbacks,
} from '../src/callback-handler';
import { attachToHead, createScriptElement } from '../src/dom-operations';

vi.mock( '../src/dom-operations', () => ( {
	attachToHead: vi.fn(),
	createScriptElement: vi.fn(),
} ) );

describe( 'loadScript', () => {
	describe( 'loadScript( url, callback, args )', () => {
		const url = '/';
		const args = { id: 'scriptId' };

		const callback = vi.fn();

		beforeEach( function () {
			removeAllScriptCallbacks();
			loadScript( url, callback, args );
		} );

		afterEach( () => {
			removeAllScriptCallbacks();
		} );

		afterAll( () => {
			attachToHead.mockReset();
			createScriptElement.mockReset();
		} );

		test( 'should add the callback onto the pending callbacks object', () => {
			expect( getCallbacksMap().get( url ) ).toEqual( new Set( [ callback ] ) );
		} );

		test( 'should call functions attachToHead and createScriptElement', () => {
			expect( attachToHead ).toHaveBeenCalled();
			expect( createScriptElement ).toHaveBeenCalledWith( url, args );
		} );
	} );

	describe( 'loadjQueryDependentScript( scriptURL, callback, args )', () => {
		const url = '/';
		const args = { id: 'scriptId' };

		beforeAll( function () {
			removeAllScriptCallbacks();
		} );

		afterEach( () => {
			removeAllScriptCallbacks();
			attachToHead.mockReset();
			createScriptElement.mockReset();
		} );

		test( 'should use window.jQuery if available', () => {
			vi.stubGlobal( 'jQuery', {} );

			const callback = vi.fn();
			loadjQueryDependentScript( url, callback, args );

			expect( createScriptElement ).toHaveBeenCalledTimes( 1 );
			expect( createScriptElement ).toHaveBeenLastCalledWith( url, args );

			executeCallbacks( url );
			expect( callback ).toHaveBeenCalledTimes( 1 );

			vi.unstubAllGlobals();
		} );

		test( 'should sequentially load the jQuery script and the script from the URL (in that order)', () => {
			return new Promise( ( done ) => {
				// NOTE: jsdom has jQuery attached to the window. We temporarily replace this
				// jQuery instance fir this test.
				vi.stubGlobal( 'jQuery', false );

				const callback = vi.fn();
				loadjQueryDependentScript( url ).then( callback );

				expect( createScriptElement ).toHaveBeenCalledTimes( 1 );
				expect( createScriptElement ).toHaveBeenLastCalledWith( JQUERY_URL, undefined );

				executeCallbacks( JQUERY_URL );

				// enforce an event loop tick to make sure all internal Promises got resolved
				setTimeout( () => {
					expect( createScriptElement ).toHaveBeenCalledTimes( 2 );
					expect( createScriptElement ).toHaveBeenLastCalledWith( url, undefined );

					executeCallbacks( url );

					// enforce an event loop tick to make sure all internal Promises got resolved
					setTimeout( () => {
						expect( callback ).toHaveBeenCalledTimes( 1 );

						vi.unstubAllGlobals();
						done();
					}, 0 );
				}, 0 );
			} );
		} );

		test( 'should call the callback once, after the script from the URL has loaded', async () => {
			vi.stubGlobal( 'jQuery', false );

			const callback = vi.fn();
			loadjQueryDependentScript( url, callback, args );

			executeCallbacks( JQUERY_URL );
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( createScriptElement ).toHaveBeenLastCalledWith( url, args );
			expect( callback ).not.toHaveBeenCalled();

			executeCallbacks( url );
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( callback ).toHaveBeenCalledTimes( 1 );
			expect( callback ).toHaveBeenCalledWith( null );

			vi.unstubAllGlobals();
		} );

		test( 'should pass the error to the callback once if the script from the URL fails to load', async () => {
			vi.stubGlobal( 'jQuery', false );

			const callback = vi.fn();
			const error = new Error( 'Failed to load script' );
			loadjQueryDependentScript( url, callback, args );

			executeCallbacks( JQUERY_URL );
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			executeCallbacks( url, error );
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( callback ).toHaveBeenCalledTimes( 1 );
			expect( callback ).toHaveBeenCalledWith( error );

			vi.unstubAllGlobals();
		} );
	} );
} );
