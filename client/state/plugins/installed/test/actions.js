import { invokeSurvicateEvent } from '@automattic/survicate';
import nock from 'nock';
import { vi } from 'vitest';
import {
	INSTALL_PLUGIN,
	REMOVE_PLUGIN,
	UPDATE_PLUGIN,
	ACTIVATE_PLUGIN,
	DEACTIVATE_PLUGIN,
	ENABLE_AUTOUPDATE_PLUGIN,
	DISABLE_AUTOUPDATE_PLUGIN,
} from 'calypso/lib/plugins/constants';
import {
	PLUGINS_ALL_RECEIVE,
	PLUGINS_ALL_REQUEST,
	PLUGINS_ALL_REQUEST_SUCCESS,
	PLUGINS_ALL_REQUEST_FAILURE,
	PLUGINS_RECEIVE,
	PLUGINS_REQUEST,
	PLUGINS_REQUEST_SUCCESS,
	PLUGINS_REQUEST_FAILURE,
	PLUGIN_ACTIVATE_REQUEST,
	PLUGIN_ACTIVATE_REQUEST_SUCCESS,
	PLUGIN_ACTIVATE_REQUEST_FAILURE,
	PLUGIN_DEACTIVATE_REQUEST,
	PLUGIN_DEACTIVATE_REQUEST_SUCCESS,
	PLUGIN_DEACTIVATE_REQUEST_FAILURE,
	PLUGIN_UPDATE_REQUEST,
	PLUGIN_UPDATE_REQUEST_SUCCESS,
	PLUGIN_UPDATE_REQUEST_FAILURE,
	PLUGIN_AUTOUPDATE_ENABLE_REQUEST,
	PLUGIN_AUTOUPDATE_ENABLE_REQUEST_SUCCESS,
	PLUGIN_AUTOUPDATE_ENABLE_REQUEST_FAILURE,
	PLUGIN_AUTOUPDATE_DISABLE_REQUEST,
	PLUGIN_AUTOUPDATE_DISABLE_REQUEST_SUCCESS,
	PLUGIN_AUTOUPDATE_DISABLE_REQUEST_FAILURE,
	PLUGIN_INSTALL_REQUEST,
	PLUGIN_INSTALL_REQUEST_SUCCESS,
	PLUGIN_INSTALL_REQUEST_FAILURE,
	PLUGIN_REMOVE_REQUEST,
	PLUGIN_REMOVE_REQUEST_SUCCESS,
	PLUGIN_REMOVE_REQUEST_FAILURE,
	SITE_PLUGIN_UPDATED,
	PLUGIN_ACTION_STATUS_UPDATE,
	ANALYTICS_STAT_BUMP,
} from 'calypso/state/action-types';
import {
	fetchSitePlugins,
	fetchAllPlugins,
	activatePlugin,
	deactivatePlugin,
	updatePlugin,
	enableAutoupdatePlugin,
	disableAutoupdatePlugin,
	installPlugin,
	removePlugin,
	handleDispatchSuccessCallback,
} from '../actions';
import {
	akismet,
	akismetWithSites,
	helloDolly,
	jetpack,
	jetpackWithSites,
	jetpackUpdated,
	inApiV1_2Format,
} from './fixtures/plugins';

jest.mock( '@automattic/survicate', () => ( {
	invokeSurvicateEvent: jest.fn(),
} ) );

describe( 'actions', () => {
	const spy = vi.fn();

	const statBumps = ( group, name ) =>
		spy.mock.calls
			.map( ( [ action ] ) => action )
			.filter( ( action ) => action?.type === ANALYTICS_STAT_BUMP )
			.map( ( action ) => action.meta.analytics[ 0 ].payload )
			.filter( ( payload ) => payload.group === group && payload.name === name );

	const getState = () => ( {
		currentUser: {
			capabilities: {
				2916284: {
					manage_options: true,
				},
			},
		},
		sites: {
			items: {
				2916284: {
					ID: 2916284,
				},
			},
		},
	} );

	afterEach( () => {
		spy.mockClear();
		invokeSurvicateEvent.mockClear();
	} );

	describe( '#fetchAllPlugins()', () => {
		describe( 'success', () => {
			beforeAll( () => {
				nock( 'https://public-api.wordpress.com:443' )
					.persist()
					.get( '/rest/v1.1/me/sites/plugins' )
					.reply( 200, {
						sites: {
							2916284: [ akismet, helloDolly, jetpack ],
						},
					} )
					.post( '/rest/v1.1/sites/2916284/plugins/jetpack%2Fjetpack/update' )
					.reply( 200, jetpackUpdated );
			} );

			afterAll( () => {
				nock.cleanAll();
			} );

			test( 'should dispatch fetch all action when triggered', () => {
				fetchAllPlugins()( spy, getState );
				expect( spy ).toHaveBeenCalledWith( {
					type: PLUGINS_ALL_REQUEST,
				} );
			} );

			test( 'should dispatch plugins request success action when request completes', async () => {
				await fetchAllPlugins()( spy, getState );
				expect( spy ).toHaveBeenCalledWith( {
					type: PLUGINS_ALL_REQUEST_SUCCESS,
				} );
			} );

			test( 'should dispatch plugins receive action when request completes', async () => {
				await fetchAllPlugins()( spy, getState );
				expect( spy ).toHaveBeenCalledWith( {
					type: PLUGINS_ALL_RECEIVE,
					allSitesPlugins: {
						2916284: [ akismet, helloDolly, jetpack ],
					},
				} );
			} );
		} );

		describe( 'failure', () => {
			const message =
				'An active access token must be used to query information about the current user.';

			beforeAll( () => {
				nock( 'https://public-api.wordpress.com:443' )
					.persist()
					.get( '/rest/v1.1/me/sites/plugins' )
					.reply( 403, {
						error: 'authorization_required',
						message,
					} );
			} );

			afterAll( () => {
				nock.cleanAll();
			} );

			test( 'should dispatch fail action when request fails', async () => {
				await fetchAllPlugins()( spy, getState );
				expect( spy ).toHaveBeenCalledWith( {
					type: PLUGINS_ALL_REQUEST_FAILURE,
					error: expect.objectContaining( {
						message,
					} ),
				} );
			} );
		} );
	} );

	describe( '#fetchSitePlugins()', () => {
		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.get( '/rest/v1.1/sites/2916284/plugins' )
				.reply( 200, {
					plugins: [ akismet, helloDolly, jetpack ],
				} )
				.get( '/rest/v1.1/sites/77203074/plugins' )
				.reply( 403, {
					error: 'unauthorized',
					message: 'This endpoint is only available for Jetpack powered Sites',
				} )
				.post( '/rest/v1.1/sites/2916284/plugins/jetpack%2Fjetpack/update' )
				.reply( 200, jetpackUpdated );
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		test( 'should dispatch fetch action when triggered', () => {
			fetchSitePlugins( 2916284 )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGINS_REQUEST,
				siteId: 2916284,
			} );
		} );

		test( 'should dispatch plugins receive action when request completes', async () => {
			await fetchSitePlugins( 2916284 )( spy, getState );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGINS_RECEIVE,
				siteId: 2916284,
				data: [ akismet, helloDolly, jetpack ],
			} );
		} );

		// The marketplace install page only treats a plugin as missing on a list that arrived.
		test( 'should dispatch plugin request success action and resolve true when request completes', async () => {
			const listed = await fetchSitePlugins( 2916284 )( spy, getState );
			expect( listed ).toBe( true );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGINS_REQUEST_SUCCESS,
				siteId: 2916284,
			} );
		} );

		test( 'should dispatch fail action and resolve false when request fails', async () => {
			const listed = await fetchSitePlugins( 77203074 )( spy, getState );
			expect( listed ).toBe( false );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGINS_REQUEST_FAILURE,
				siteId: 77203074,
				error: expect.objectContaining( {
					message: 'This endpoint is only available for Jetpack powered Sites',
				} ),
			} );
		} );
	} );

	describe( '#activatePlugin()', () => {
		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.2/sites/2916284/plugins/akismet%2Fakismet', { active: true } )
				.reply( 200, inApiV1_2Format( { ...akismet, active: true, log: [ 'Plugin activated.' ] } ) )
				.post( '/rest/v1.2/sites/2916284/plugins/fake%2Ffake' )
				.reply( 400, {
					error: 'activation_error',
					message: 'Plugin file does not exist.',
				} )
				.post( '/rest/v1.2/sites/2916284/plugins/alreadyactive%2Falreadyactive', {
					active: true,
				} )
				.reply(
					200,
					inApiV1_2Format( {
						id: 'alreadyactive/alreadyactive',
						slug: 'alreadyactive',
						name: 'Already Active',
						active: true,
					} )
				);
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		// Calypso still believes the plugin is inactive, so the early-return guard does not apply.
		const alreadyActive = {
			slug: 'alreadyactive',
			id: 'alreadyactive/alreadyactive',
			sites: { [ 2916284 ]: { active: false } },
		};

		test( 'should dispatch request action when triggered', () => {
			activatePlugin( 2916284, {
				...akismetWithSites,
				sites: { [ 2916284 ]: { active: false } },
			} )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_ACTIVATE_REQUEST,
				action: ACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			} );
		} );

		test( 'should dispatch plugin activate request success action when request completes', async () => {
			await activatePlugin( 2916284, {
				...akismetWithSites,
				sites: { [ 2916284 ]: { active: false } },
			} )( spy, getState );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_ACTIVATE_REQUEST_SUCCESS,
				action: ACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
				data: {
					...akismet,
					active: true,
					log: [ 'Plugin activated.' ],
				},
			} );
		} );

		test( 'should dispatch fail action when request fails', async () => {
			await activatePlugin( 2916284, {
				slug: 'fake',
				id: 'fake/fake',
				sites: { [ 2916284 ]: { active: false } },
			} )( spy, getState );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_ACTIVATE_REQUEST_FAILURE,
				action: ACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'fake/fake',
				error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
			} );
		} );

		test( 'should record one failure and no success when the request fails', async () => {
			await activatePlugin( 2916284, {
				slug: 'fake',
				id: 'fake/fake',
				sites: { [ 2916284 ]: { active: false } },
			} )( spy, getState );

			expect( spy ).not.toHaveBeenCalledWith(
				expect.objectContaining( { type: PLUGIN_ACTIVATE_REQUEST_SUCCESS } )
			);
			expect( statBumps( 'calypso_plugin_activated', 'failed' ) ).toHaveLength( 1 );
			expect( statBumps( 'calypso_plugin_activated', 'succeeded' ) ).toHaveLength( 0 );
		} );

		test( 'should fire the pluginActivated Survicate event when the request completes', async () => {
			await activatePlugin( 2916284, {
				...akismetWithSites,
				sites: { [ 2916284 ]: { active: false } },
			} )( spy, getState );

			expect( invokeSurvicateEvent ).toHaveBeenCalledTimes( 1 );
			expect( invokeSurvicateEvent ).toHaveBeenCalledWith( 'pluginActivated' );
		} );

		test( 'should not fire the pluginActivated Survicate event when the request fails', async () => {
			await activatePlugin( 2916284, {
				slug: 'fake',
				id: 'fake/fake',
				sites: { [ 2916284 ]: { active: false } },
			} )( spy, getState );

			expect( invokeSurvicateEvent ).not.toHaveBeenCalled();
		} );

		test( 'should not fire the pluginActivated Survicate event when Calypso already sees it active', async () => {
			await activatePlugin( 2916284, akismetWithSites )( spy, getState );

			expect( invokeSurvicateEvent ).not.toHaveBeenCalled();
		} );

		test( 'should record one success with the plugin marked active when it is already active', async () => {
			await activatePlugin( 2916284, alreadyActive )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_ACTIVATE_REQUEST_SUCCESS,
				action: ACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'alreadyactive/alreadyactive',
				data: {
					id: 'alreadyactive/alreadyactive',
					slug: 'alreadyactive',
					name: 'Already Active',
					active: true,
				},
			} );
			expect( spy ).not.toHaveBeenCalledWith(
				expect.objectContaining( { type: PLUGIN_ACTIVATE_REQUEST_FAILURE } )
			);
			expect( statBumps( 'calypso_plugin_activated', 'succeeded' ) ).toHaveLength( 1 );
			expect( statBumps( 'calypso_plugin_activated', 'failed' ) ).toHaveLength( 0 );
		} );
	} );

	describe( '#deactivatePlugin()', () => {
		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.2/sites/2916284/plugins/akismet%2Fakismet', { active: false } )
				.reply(
					200,
					inApiV1_2Format( { ...akismet, active: false, log: [ 'Plugin deactivated.' ] } )
				)
				.post( '/rest/v1.2/sites/2916284/plugins/fake%2Ffake' )
				.reply( 400, {
					error: 'deactivation_error',
					message: 'Plugin file does not exist.',
				} )
				.post( '/rest/v1.2/sites/2916284/plugins/alreadyinactive%2Falreadyinactive', {
					active: false,
				} )
				.reply(
					200,
					inApiV1_2Format( {
						id: 'alreadyinactive/alreadyinactive',
						slug: 'alreadyinactive',
						name: 'Already Inactive',
						active: false,
					} )
				);
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		// Calypso still believes the plugin is active, so the early-return guard does not apply.
		const alreadyInactive = {
			slug: 'alreadyinactive',
			id: 'alreadyinactive/alreadyinactive',
			sites: { [ 2916284 ]: { active: true } },
		};

		test( 'should dispatch request action when triggered', () => {
			deactivatePlugin( 2916284, akismetWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_DEACTIVATE_REQUEST,
				action: DEACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			} );
		} );

		test( 'should dispatch plugin deactivate request success action when request completes', async () => {
			await deactivatePlugin( 2916284, akismetWithSites )( spy, getState );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_DEACTIVATE_REQUEST_SUCCESS,
				action: DEACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
				data: { ...akismet, active: false, log: [ 'Plugin deactivated.' ] },
			} );
		} );

		test( 'should dispatch fail action when request fails', async () => {
			await deactivatePlugin( 2916284, { slug: 'fake', id: 'fake/fake', active: true } )(
				spy,
				getState
			);
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_DEACTIVATE_REQUEST_FAILURE,
				action: DEACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'fake/fake',
				error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
			} );
		} );

		test( 'should record one failure and no success when the request fails', async () => {
			await deactivatePlugin( 2916284, { slug: 'fake', id: 'fake/fake', active: true } )(
				spy,
				getState
			);

			expect( spy ).not.toHaveBeenCalledWith(
				expect.objectContaining( { type: PLUGIN_DEACTIVATE_REQUEST_SUCCESS } )
			);
			expect( statBumps( 'calypso_plugin_deactivated', 'failed' ) ).toHaveLength( 1 );
			expect( statBumps( 'calypso_plugin_deactivated', 'succeeded' ) ).toHaveLength( 0 );
		} );

		test( 'should fire the pluginDeactivated Survicate event when the request completes', async () => {
			await deactivatePlugin( 2916284, akismetWithSites )( spy, getState );

			expect( invokeSurvicateEvent ).toHaveBeenCalledTimes( 1 );
			expect( invokeSurvicateEvent ).toHaveBeenCalledWith( 'pluginDeactivated' );
		} );

		test( 'should not fire the pluginDeactivated Survicate event when the request fails', async () => {
			await deactivatePlugin( 2916284, { slug: 'fake', id: 'fake/fake', active: true } )(
				spy,
				getState
			);

			expect( invokeSurvicateEvent ).not.toHaveBeenCalled();
		} );

		test( 'should record one success with the plugin marked inactive when it is already inactive', async () => {
			await deactivatePlugin( 2916284, alreadyInactive )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_DEACTIVATE_REQUEST_SUCCESS,
				action: DEACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'alreadyinactive/alreadyinactive',
				data: {
					id: 'alreadyinactive/alreadyinactive',
					slug: 'alreadyinactive',
					name: 'Already Inactive',
					active: false,
				},
			} );
			expect( spy ).not.toHaveBeenCalledWith(
				expect.objectContaining( { type: PLUGIN_DEACTIVATE_REQUEST_FAILURE } )
			);
			expect( statBumps( 'calypso_plugin_deactivated', 'succeeded' ) ).toHaveLength( 1 );
			expect( statBumps( 'calypso_plugin_deactivated', 'failed' ) ).toHaveLength( 0 );
		} );
	} );

	describe( '#updatePlugin()', () => {
		const site = {
			ID: 2916284,
			jetpack: true,
			canUpdateFiles: true,
		};

		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/jetpack%2Fjetpack/update' )
				.reply( 200, jetpackUpdated )
				.post( '/rest/v1.1/sites/2916284/plugins/akismet%2Fakismet/update' )
				.reply( 200, { ...akismet, log: [ 'No update needed' ] } )
				.post( '/rest/v1.1/sites/2916284/plugins/fake%2Ffake/update' )
				.reply( 400, {
					error: 'unknown_plugin',
					message: 'Plugin file does not exist.',
				} );
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		test( 'should dispatch request action when triggered', () => {
			updatePlugin( site.ID, jetpackWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_UPDATE_REQUEST,
				action: UPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'jetpack/jetpack',
			} );
		} );

		test( 'should dispatch plugin update request success action when request completes', () => {
			const response = updatePlugin( site.ID, jetpackWithSites )( spy, getState );
			return response.then( () => {
				expect( spy ).toHaveBeenCalledWith( {
					type: PLUGIN_UPDATE_REQUEST_SUCCESS,
					action: UPDATE_PLUGIN,
					siteId: 2916284,
					pluginId: 'jetpack/jetpack',
					data: jetpackUpdated,
				} );
			} );
		} );

		test( 'should dispatch site update action when request completes', () => {
			const response = updatePlugin( site.ID, jetpackWithSites )( spy, getState );
			return response.then( () => {
				expect( spy ).toHaveBeenCalledWith( {
					type: SITE_PLUGIN_UPDATED,
					siteId: 2916284,
				} );
			} );
		} );

		test( 'should dispatch fail action when request fails', () => {
			const response = updatePlugin( site.ID, { slug: 'fake', id: 'fake/fake', update: {} } )(
				spy,
				getState
			);
			return response.then( () => {
				expect( spy ).toHaveBeenCalledWith( {
					type: PLUGIN_UPDATE_REQUEST_FAILURE,
					action: UPDATE_PLUGIN,
					siteId: 2916284,
					pluginId: 'fake/fake',
					error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
				} );
			} );
		} );

		test( 'should fire the pluginUpdated Survicate event when the request completes', async () => {
			await updatePlugin( site.ID, jetpackWithSites )( spy, getState );

			expect( invokeSurvicateEvent ).toHaveBeenCalledTimes( 1 );
			expect( invokeSurvicateEvent ).toHaveBeenCalledWith( 'pluginUpdated' );
		} );

		test( 'should not fire the pluginUpdated Survicate event when the request fails', async () => {
			await updatePlugin( site.ID, { slug: 'fake', id: 'fake/fake', update: {} } )( spy, getState );

			expect( invokeSurvicateEvent ).not.toHaveBeenCalled();
		} );

		test( 'should dispatch site update actions when plugin already up-to-date', async () => {
			await updatePlugin( site.ID, jetpackWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_UPDATE_REQUEST_SUCCESS,
				action: UPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'jetpack/jetpack',
				data: jetpackUpdated,
			} );
		} );
	} );

	describe( '#enableAutoupdatePlugin()', () => {
		const site = {
			ID: 2916284,
			jetpack: true,
			canUpdateFiles: true,
			canAutoupdateFiles: true,
			capabilities: {
				manage_options: true,
			},
		};

		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/akismet%2Fakismet', { autoupdate: true } )
				.reply( 200, { ...akismet, autoupdate: true } )
				.post( '/rest/v1.1/sites/2916284/plugins/fake%2Ffake', { autoupdate: true } )
				.reply( 400, {
					error: 'unknown_plugin',
					message: 'Plugin file does not exist.',
				} )
				.post( '/rest/v1.1/sites/2916284/plugins/jetpack%2Fjetpack', { autoupdate: true } )
				.reply( 200, { ...jetpack, autoupdate: true } )
				.post( '/rest/v1.1/sites/2916284/plugins/jetpack%2Fjetpack/update' )
				.reply( 200, jetpackUpdated );
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		test( 'should dispatch request action when triggered', () => {
			enableAutoupdatePlugin( site.ID, {
				...akismetWithSites,
				sites: { [ 2916284 ]: { autoupdate: false } },
			} )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_AUTOUPDATE_ENABLE_REQUEST,
				action: ENABLE_AUTOUPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			} );
		} );

		test( 'should dispatch plugin enable autoupdate request success action when request completes', async () => {
			await enableAutoupdatePlugin( site.ID, {
				...akismetWithSites,
				sites: { [ 2916284 ]: { autoupdate: false } },
			} )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_AUTOUPDATE_ENABLE_REQUEST_SUCCESS,
				action: ENABLE_AUTOUPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
				data: { ...akismet, autoupdate: true },
			} );
		} );

		test( 'should dispatch fail action when request fails', async () => {
			await enableAutoupdatePlugin( site.ID, { slug: 'fake', id: 'fake/fake' } )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_AUTOUPDATE_ENABLE_REQUEST_FAILURE,
				action: ENABLE_AUTOUPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'fake/fake',
				error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
			} );
		} );

		test( 'should dispatch plugin update request', async () => {
			await enableAutoupdatePlugin( site.ID, {
				...jetpackWithSites,
				sites: { [ 2916284 ]: { autoupdate: false } },
			} )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_UPDATE_REQUEST,
				action: UPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'jetpack/jetpack',
			} );
		} );
	} );

	describe( '#disableAutoupdatePlugin()', () => {
		const site = {
			ID: 2916284,
			jetpack: true,
			canUpdateFiles: true,
			canAutoupdateFiles: true,
			capabilities: {
				manage_options: true,
			},
		};

		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/akismet%2Fakismet', { autoupdate: false } )
				.reply( 200, { ...akismet, autoupdate: false } )
				.post( '/rest/v1.1/sites/2916284/plugins/fake%2Ffake', { autoupdate: false } )
				.reply( 400, {
					error: 'unknown_plugin',
					message: 'Plugin file does not exist.',
				} );
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		test( 'should dispatch request action when triggered', () => {
			disableAutoupdatePlugin( site.ID, akismetWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_AUTOUPDATE_DISABLE_REQUEST,
				action: DISABLE_AUTOUPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			} );
		} );

		test( 'should dispatch plugin disable autoupdate request success action when request completes', async () => {
			await disableAutoupdatePlugin( site.ID, akismetWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_AUTOUPDATE_DISABLE_REQUEST_SUCCESS,
				action: DISABLE_AUTOUPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
				data: { ...akismet, autoupdate: false },
			} );
		} );

		test( 'should dispatch fail action when request fails', async () => {
			await disableAutoupdatePlugin( site.ID, { slug: 'fake', id: 'fake/fake', autoupdate: true } )(
				spy,
				getState
			);

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_AUTOUPDATE_DISABLE_REQUEST_FAILURE,
				action: DISABLE_AUTOUPDATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'fake/fake',
				error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
			} );
		} );
	} );

	describe( '#installPlugin()', () => {
		const site = {
			ID: 2916284,
			jetpack: true,
			canUpdateFiles: true,
			isMainNetworkSite: true,
			capabilities: {
				manage_options: true,
			},
		};

		// Installs cleanly, then fails to activate.
		const unactivatable = {
			id: 'unactivatable/unactivatable',
			slug: 'unactivatable',
			name: 'Unactivatable',
			active: false,
		};

		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/install', { slug: 'jetpack' } )
				.reply( 200, jetpackUpdated )
				.post( '/rest/v1.1/sites/2916284/plugins/install', { slug: 'fake' } )
				.reply( 400, {
					error: 'unknown_plugin',
					message: 'Plugin file does not exist.',
				} )
				.post( '/rest/v1.1/sites/2916284/plugins/install', { slug: 'unactivatable' } )
				.reply( 200, unactivatable );
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.2/sites/2916284/plugins/unactivatable%2Funactivatable', { active: true } )
				.reply( 400, {
					error: 'activation_error',
					message: 'The plugin generated unexpected output.',
				} );
			// Answer the update and autoupdate calls too, so that a caller recovering from the
			// activation error would reach a success rather than stalling on an unmocked request.
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/unactivatable%2Funactivatable/update' )
				.reply( 200, unactivatable )
				.post( '/rest/v1.1/sites/2916284/plugins/unactivatable%2Funactivatable', {
					autoupdate: true,
				} )
				.reply( 200, { ...unactivatable, autoupdate: true } );
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/jetpack%2Fjetpack', { autoupdate: true } )
				.reply( 200, { ...jetpackUpdated, autoupdate: true } );
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.2/sites/2916284/plugins/jetpack%2Fjetpack', { active: true } )
				.reply(
					200,
					inApiV1_2Format( { ...jetpackUpdated, active: true, log: [ 'Plugin activated.' ] } )
				);
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		test( 'should dispatch request action when triggered', async () => {
			await installPlugin( site.ID, { slug: 'jetpack', id: 'jetpack/jetpack' } )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_INSTALL_REQUEST,
				action: INSTALL_PLUGIN,
				siteId: 2916284,
				pluginId: 'jetpack/jetpack',
			} );
		} );

		test( 'should dispatch plugin install request success action when request completes', async () => {
			await installPlugin( site.ID, { slug: 'jetpack', id: 'jetpack/jetpack' } )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_INSTALL_REQUEST_SUCCESS,
				action: INSTALL_PLUGIN,
				siteId: 2916284,
				pluginId: 'jetpack/jetpack',
				data: jetpackUpdated,
			} );
		} );

		test( 'should dispatch fail action when request fails', async () => {
			const response = installPlugin( site.ID, { slug: 'fake', id: 'fake/fake' } )( spy, getState );

			await expect( response ).rejects.toThrow( 'Plugin file does not exist.' );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_INSTALL_REQUEST_FAILURE,
				action: INSTALL_PLUGIN,
				siteId: 2916284,
				pluginId: 'fake/fake',
				data: {},
				error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
			} );
		} );

		// On v1.2 an already-active plugin activates successfully, so an activation error is a
		// genuine failure and must not be reported as an install that worked.
		test( 'should dispatch fail action when activation fails after the install succeeds', async () => {
			const response = installPlugin( site.ID, {
				slug: 'unactivatable',
				id: 'unactivatable/unactivatable',
			} )( spy, getState );

			await expect( response ).rejects.toThrow( 'The plugin generated unexpected output.' );
			expect( spy ).not.toHaveBeenCalledWith(
				expect.objectContaining( { type: PLUGIN_INSTALL_REQUEST_SUCCESS } )
			);
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_INSTALL_REQUEST_FAILURE,
				action: INSTALL_PLUGIN,
				siteId: 2916284,
				pluginId: 'unactivatable/unactivatable',
				data: {},
				error: expect.objectContaining( { message: 'The plugin generated unexpected output.' } ),
			} );
		} );
	} );

	describe( '#removePlugin()', () => {
		const site = {
			ID: 2916284,
			jetpack: true,
			canUpdateFiles: true,
			isMainNetworkSite: true,
			capabilities: {
				manage_options: true,
			},
		};

		beforeAll( () => {
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/akismet%2Fakismet/delete' )
				.reply( 200, { ...akismet, log: [ 'Plugin deleted' ] } )
				.post( '/rest/v1.1/sites/2916284/plugins/fake%2Ffake/delete' )
				.reply( 400, {
					error: 'unknown_plugin',
					message: 'Plugin file does not exist.',
				} );
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.1/sites/2916284/plugins/akismet%2Fakismet', { autoupdate: false } )
				.reply( 200, { ...akismet, autoupdate: false } );
			nock( 'https://public-api.wordpress.com:443' )
				.persist()
				.post( '/rest/v1.2/sites/2916284/plugins/akismet%2Fakismet', { active: false } )
				.reply(
					200,
					inApiV1_2Format( { ...akismet, active: false, log: [ 'Plugin deactivated.' ] } )
				);
		} );

		afterAll( () => {
			nock.cleanAll();
		} );

		test( 'should dispatch request action when triggered', () => {
			removePlugin( site.ID, akismetWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_REMOVE_REQUEST,
				action: REMOVE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			} );
		} );

		test( 'should dispatch plugin remove request success action when request completes', async () => {
			await removePlugin( site.ID, akismetWithSites )( spy, getState );

			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_REMOVE_REQUEST_SUCCESS,
				action: REMOVE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			} );
		} );

		test( 'should dispatch fail action when request fails', async () => {
			const response = removePlugin( site.ID, { slug: 'fake', id: 'fake/fake' } )( spy, getState );

			await expect( response ).rejects.toThrow( 'Plugin file does not exist.' );
			expect( spy ).toHaveBeenCalledWith( {
				type: PLUGIN_REMOVE_REQUEST_FAILURE,
				action: REMOVE_PLUGIN,
				siteId: 2916284,
				pluginId: 'fake/fake',
				error: expect.objectContaining( { message: 'Plugin file does not exist.' } ),
			} );
		} );
	} );

	describe( '#handleDispatchSuccessCallback()', () => {
		test( 'should dispatch status update and the action dispatch call when a plugin is activated successfully', () => {
			vi.useFakeTimers();
			vi.spyOn( global, 'setTimeout' );
			const defaultAction = {
				action: ACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
			};
			handleDispatchSuccessCallback( defaultAction, {} )( spy );

			expect( spy.mock.calls[ 0 ][ 0 ] ).toEqual( {
				type: PLUGIN_ACTION_STATUS_UPDATE,
				action: ACTIVATE_PLUGIN,
				siteId: 2916284,
				pluginId: 'akismet/akismet',
				data: {
					statusRecentlyChanged: true,
				},
			} );

			expect( setTimeout ).toHaveBeenCalledTimes( 1 );
			expect( setTimeout ).toHaveBeenLastCalledWith( expect.any( Function ), 3000 );
		} );
	} );
} );
