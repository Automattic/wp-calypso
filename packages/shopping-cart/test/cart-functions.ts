import { vi } from 'vitest';
import { findCartKeyFromSiteSlug } from '../src/cart-functions';
import type { ResponseCart } from '../src/types';

vi.useFakeTimers();

const cart = { cart_key: 12345 } as ResponseCart;
const never = () => new Promise< ResponseCart >( () => {} );

describe( 'findCartKeyFromSiteSlug', () => {
	it( 'returns the cart key from the first attempt', async () => {
		const getCart = vi.fn().mockResolvedValue( cart );
		await expect( findCartKeyFromSiteSlug( 'example.wordpress.com', getCart ) ).resolves.toBe(
			12345
		);
		expect( getCart ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'retries a hung request and returns the cart key from the next attempt', async () => {
		const getCart = vi.fn().mockImplementationOnce( never ).mockResolvedValue( cart );
		const promise = findCartKeyFromSiteSlug( 'example.wordpress.com', getCart );
		await vi.advanceTimersByTimeAsync( 5000 );
		await expect( promise ).resolves.toBe( 12345 );
		expect( getCart ).toHaveBeenCalledTimes( 2 );
	} );

	// On a slow connection, the cart can answer after more than a second.
	it( 'waits longer than a second for an attempt', async () => {
		const getCart = vi
			.fn()
			.mockImplementationOnce(
				() => new Promise( ( resolve ) => setTimeout( () => resolve( cart ), 2000 ) )
			)
			.mockImplementation( never );
		const promise = findCartKeyFromSiteSlug( 'example.wordpress.com', getCart );
		await vi.advanceTimersByTimeAsync( 2000 );
		await expect( promise ).resolves.toBe( 12345 );
		expect( getCart ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'returns the cart key from an attempt that answers after its time limit', async () => {
		const getCart = vi
			.fn()
			.mockImplementationOnce(
				() => new Promise( ( resolve ) => setTimeout( () => resolve( cart ), 6000 ) )
			)
			.mockImplementation( never );
		const promise = findCartKeyFromSiteSlug( 'example.wordpress.com', getCart );
		await vi.advanceTimersByTimeAsync( 6000 );
		await expect( promise ).resolves.toBe( 12345 );
		expect( getCart ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'rejects after three timed-out attempts', async () => {
		const getCart = vi.fn().mockImplementation( never );
		const promise = findCartKeyFromSiteSlug( 'example.wordpress.com', getCart );
		const assertion = expect( promise ).rejects.toThrow( 'request timed out' );
		await vi.advanceTimersByTimeAsync( 15000 );
		await assertion;
		expect( getCart ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'rejects with a non-timeout error after a timeout without further retries', async () => {
		const getCart = vi
			.fn()
			.mockImplementationOnce( never )
			.mockRejectedValue( new Error( 'not found' ) );
		const promise = findCartKeyFromSiteSlug( 'example.wordpress.com', getCart );
		const assertion = expect( promise ).rejects.toThrow( 'not found' );
		await vi.advanceTimersByTimeAsync( 5000 );
		await assertion;
		expect( getCart ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'rejects when getCart throws synchronously', async () => {
		const getCart = vi.fn().mockImplementation( () => {
			throw new Error( 'sync throw' );
		} );
		await expect( findCartKeyFromSiteSlug( 'example.wordpress.com', getCart ) ).rejects.toThrow(
			'sync throw'
		);
		expect( getCart ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'rejects with a non-timeout error without retrying', async () => {
		const getCart = vi.fn().mockRejectedValue( new Error( 'not found' ) );
		await expect( findCartKeyFromSiteSlug( 'example.wordpress.com', getCart ) ).rejects.toThrow(
			'not found'
		);
		expect( getCart ).toHaveBeenCalledTimes( 1 );
	} );
} );
