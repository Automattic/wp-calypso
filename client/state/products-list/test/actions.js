import { vi } from 'vitest';
import {
	PRODUCTS_LIST_RECEIVE,
	PRODUCTS_LIST_REQUEST,
	PRODUCTS_LIST_REQUEST_FAILURE,
} from 'calypso/state/action-types';
import useNock from 'calypso/test-helpers/use-nock';
import { receiveProductsList, requestProductsList } from '../actions';

describe( 'actions', () => {
	let spy;
	let location;

	beforeEach( () => {
		spy = vi.fn();
		location = { search: '' };
		global.window = { location };
	} );

	const businessPlan = {
		product_id: 1008,
		product_name: 'WordPress.com Business',
		product_slug: 'business-bundle',
		is_domain_registration: false,
		description: '',
		cost: 300,
		cost_display: '$300',
	};

	describe( '#receiveProductsList()', () => {
		test( 'should return an action object', () => {
			const action = receiveProductsList( { businessPlan } );

			expect( action ).toEqual( {
				type: PRODUCTS_LIST_RECEIVE,
				productsList: { businessPlan },
				productsListType: null,
				isPartialList: false,
			} );
		} );
	} );

	describe( '#requestProductsList()', () => {
		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.get( '/rest/v1.1/products' )
				.twice()
				.reply( 200, { businessPlan } )
				.get( '/rest/v1.1/products' )
				.reply( 500, {
					error: 'server_error',
					message: 'A server error occurred',
				} );
		} );

		test( 'should dispatch fetch action when thunk triggered', () => {
			requestProductsList()( spy );

			expect( spy ).toHaveBeenCalledWith( { type: PRODUCTS_LIST_REQUEST } );
		} );

		test( 'should dispatch product list receive action when request completes', () => {
			return requestProductsList()( spy ).then( () => {
				expect( spy ).toHaveBeenCalledWith( {
					type: PRODUCTS_LIST_RECEIVE,
					productsList: { businessPlan },
					productsListType: null,
					isPartialList: false,
				} );
			} );
		} );

		test( 'should dispatch fail action when request fails', () => {
			return requestProductsList()( spy ).then( () => {
				expect( spy ).toHaveBeenCalledWith( {
					type: PRODUCTS_LIST_REQUEST_FAILURE,
					error: expect.objectContaining( { message: 'A server error occurred' } ),
				} );
			} );
		} );
	} );

	describe( '#requestProductsList() with a site query argument', () => {
		let sentPaths;

		beforeEach( () => {
			sentPaths = new Set();
		} );

		useNock( ( nock ) => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.get( ( uri ) => !! sentPaths.add( uri ) )
				.reply( 200, {} );
		} );

		test.each( [
			[ '?site=12345', [ '/rest/v1.1/sites/12345/products' ] ],
			[ '?site=example.wordpress.com', [ '/rest/v1.1/sites/example.wordpress.com/products' ] ],
			[ '?site=example.com%3A%3Ablog', [ '/rest/v1.1/sites/example.com%3A%3Ablog/products' ] ],
			[ '?site=x%3Fsearch%3D1%26', [ '/rest/v1.1/sites/x%3Fsearch%3D1%26/products' ] ],
			[ '?site=x%2F..%2F..%2Fother', [ '/rest/v1.1/products' ] ],
			[ '?site=x%5C..%5C..%5Cother', [ '/rest/v1.1/products' ] ],
		] )( 'for %s, requests %j', async ( search, expectedPaths ) => {
			location.search = search;

			await requestProductsList()( spy );

			expect( [ ...sentPaths ] ).toEqual( expectedPaths );
		} );
	} );
} );
