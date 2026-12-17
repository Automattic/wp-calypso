import {
	analyzeSiteMigrationSource,
	requestSiteMigrationHelp,
	saveSiteMigrationApplicationPassword,
	setupSiteMigrationAuthorization,
	shareSiteMigrationAccess,
} from '@automattic/api-core';
import {
	siteBySlugQuery,
	siteQueryFilter,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
	Button,
	TextControl,
	TextareaControl,
	VisuallyHidden,
	__experimentalInputControl as InputControl,
	__experimentalInputControlSuffixWrapper as InputControlSuffixWrapper,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { seen, unseen } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from '../../../../../../app/locale';
import Notice from '../../../../../../components/notice';
import { Text } from '../../../../../../components/text';
import { MigrationSplitLayout } from '../../../../../../sites/migration/components/wordpress-migration/split-layout';
import {
	getMigrationAuthorizationUrl,
	takeMigrationAuthorization,
} from '../../../../../../sites/migration/utils';
import type { Site } from '@automattic/api-core';
import type { FormEvent } from 'react';

function parseAccessUrl( value: string ) {
	try {
		const address = value.trim();
		const url = new URL( address.includes( '://' ) ? address : 'https://' + address );
		if (
			[ 'https:', 'http:' ].includes( url.protocol ) &&
			url.hostname.includes( '.' ) &&
			! url.username &&
			! url.password
		) {
			return url;
		}
	} catch {
		return null;
	}
	return null;
}

const LOGIN_FAILED = 'automated_migration_tools_login_and_get_cookies_test_failed';

type AccessAction = 'authorize' | 'complete-authorization' | 'share' | 'submit' | 'help';

function needsAccess( site: Site ) {
	return (
		site.site_migration.type === 'assisted-wordpress' && site.site_migration.status_v2 === 'pending'
	);
}

export function ShareAccessForm( { site, sourceUrl }: { site: Site; sourceUrl: string } ) {
	const locale = useLocale();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [ manual, setManual ] = useState( false );
	const [ isPasswordVisible, setIsPasswordVisible ] = useState( false );
	const [ isAddingNotes, setIsAddingNotes ] = useState( false );
	const [ notes, setNotes ] = useState( '' );
	const [ username, setUsername ] = useState( '' );
	const [ password, setPassword ] = useState( '' );
	const [ authorizationUrl, setAuthorizationUrl ] = useState( '' );
	const [ error, setError ] = useState( '' );
	const [ loginFailed, setLoginFailed ] = useState( false );
	const [ activeAction, setActiveAction ] = useState< AccessAction | null >( null );
	const busy = activeAction !== null;
	const pending = useRef( false );
	const leaving = useRef( false );
	const resolvedSource = useRef< string | null >( null );
	const sourceAddress = parseAccessUrl( sourceUrl );
	const source = sourceAddress?.href;

	const returnToOverview = useCallback( async () => {
		if ( leaving.current ) {
			return;
		}
		leaving.current = true;
		await navigate( {
			to: '/sites/$siteSlug/migration-overview',
			params: { siteSlug: site.slug },
			replace: true,
		} );
	}, [ navigate, site.slug ] );

	const ensurePending = useCallback( async () => {
		const current = await queryClient.fetchQuery( {
			...siteBySlugQuery( site.slug ),
			staleTime: 0,
			retry: false,
		} );
		if ( current.ID === site.ID && needsAccess( current ) ) {
			return true;
		}
		await returnToOverview();
		return false;
	}, [ queryClient, returnToOverview, site.ID, site.slug ] );

	const finish = useCallback( async () => {
		await queryClient.invalidateQueries( siteQueryFilter( site.ID ) );
		await returnToOverview();
	}, [ queryClient, returnToOverview, site.ID ] );

	const run = useCallback( async ( actionName: AccessAction, action: () => Promise< void > ) => {
		if ( pending.current ) {
			return;
		}
		pending.current = true;
		setActiveAction( actionName );
		setError( '' );
		try {
			await action();
		} catch ( reason ) {
			const code = ( reason as { code?: string } | undefined )?.code;
			let message;
			if ( actionName === 'complete-authorization' ) {
				message = __(
					'We couldn’t connect to your site. Try authorizing again or share your credentials.'
				);
			} else if ( code === LOGIN_FAILED ) {
				setLoginFailed( true );
				message = __(
					'We couldn’t verify your credentials. Check your username and password and try again.'
				);
			} else if ( code === 'too_many_requests' ) {
				message = __(
					'You’ve already sent us several migration requests today. Our team will follow up by email on the ones we’ve received.'
				);
			} else if ( code === 'migration_request_not_submitted' ) {
				message = __(
					'We couldn’t submit your migration request automatically. Our team has been notified and will reach out by email.'
				);
			} else {
				message = __(
					'We couldn’t send your migration request just now. Please try again in a few minutes.'
				);
			}
			setError( message );
		} finally {
			pending.current = false;
			setActiveAction( null );
		}
	}, [] );

	useEffect( () => {
		if ( ! busy && ! needsAccess( site ) ) {
			void returnToOverview();
		}
	}, [ busy, returnToOverview, site ] );

	useEffect( () => {
		const result = takeMigrationAuthorization( site.ID );
		if ( ! result || leaving.current || result.source !== source ) {
			return;
		}
		resolvedSource.current = result.fromUrl;
		setAuthorizationUrl( result.authorizationUrl );
		setManual( false );
		const { credentials } = result;
		if ( ! credentials ) {
			setError( __( 'Authorize WordPress.com in your WP Admin or share your credentials.' ) );
			return;
		}

		void run( 'complete-authorization', async () => {
			if ( ! ( await ensurePending() ) ) {
				return;
			}
			const { success } = await saveSiteMigrationApplicationPassword( site.ID, {
				...credentials,
				from_url: result.fromUrl,
			} );
			if ( ! success ) {
				throw new Error();
			}
			await finish();
		} );
	}, [ ensurePending, finish, run, site.ID, source ] );

	const openTicket = async ( source: string, context?: string ) => {
		const { success } = await requestSiteMigrationHelp( {
			locale,
			blog_url: site.slug,
			from_url: source,
			context,
		} );
		if ( ! success ) {
			throw new Error();
		}
	};

	const ensureSupportedSource = async ( address: string ) => {
		const info = resolvedSource.current ? null : await analyzeSiteMigrationSource( address );
		if ( ! ( await ensurePending() ) ) {
			return null;
		}
		const isWpcom = info?.platform_data?.is_wpcom;
		if ( isWpcom || ( info?.platform && info.platform !== 'wordpress' ) ) {
			await openTicket( address, isWpcom ? undefined : 'site_is_not_wordpress' );
			setError(
				isWpcom
					? __( 'This site is already on WordPress.com. Ask our team for help.' )
					: __( 'Our migration service is for WordPress sites. Ask our team for help.' )
			);
			return null;
		}
		if ( info ) {
			// Send the address the source redirects to: a login check POSTed through a redirect arrives as a GET and fails.
			resolvedSource.current = ( info.url && parseAccessUrl( info.url )?.href ) || address;
		}
		return resolvedSource.current ?? address;
	};

	const chooseAccess = ( action: 'authorize' | 'share' ) =>
		void run( action, async () => {
			const fromUrl = source && ( await ensureSupportedSource( source ) );
			if ( ! source || ! fromUrl ) {
				return;
			}
			if ( action === 'authorize' ) {
				let nextAuthorizationUrl = authorizationUrl;
				if ( ! nextAuthorizationUrl ) {
					try {
						nextAuthorizationUrl =
							( await setupSiteMigrationAuthorization( site.ID, fromUrl ) ).authorization_url ?? '';
					} catch ( reason ) {
						if (
							( reason as { code?: string } | undefined )?.code !==
							'failed_to_get_authorization_path'
						) {
							throw reason;
						}
					}
				}
				if ( nextAuthorizationUrl ) {
					try {
						const url = getMigrationAuthorizationUrl( site.ID, {
							source,
							fromUrl,
							authorizationUrl: nextAuthorizationUrl,
						} );
						if ( url ) {
							window.location.assign( url.href );
							return;
						}
					} catch {
						// If authorization cannot start, the customer can share credentials instead.
					}
				}
				setAuthorizationUrl( '' );
			}
			setManual( true );
		} );

	const submit = ( event: FormEvent< HTMLFormElement > ) => {
		event.preventDefault();
		void run( 'submit', async () => {
			const fromUrl = source && ( await ensureSupportedSource( source ) );
			if ( ! fromUrl ) {
				return;
			}
			const { success } = await shareSiteMigrationAccess( site.ID, site.slug, locale, {
				migration_type: 'credentials',
				from_url: fromUrl,
				username,
				password,
				notes,
				bypass_verification: loginFailed,
			} );
			if ( ! success ) {
				throw new Error();
			}
			setPassword( '' );
			await finish();
		} );
	};

	const resetCredentialError = () => {
		setError( '' );
		setLoginFailed( false );
	};

	const goBack = () => {
		resetCredentialError();
		setPassword( '' );
		if ( manual ) {
			setManual( false );
		} else {
			void returnToOverview();
		}
	};

	const sourceLabel = sourceAddress
		? sourceAddress.host + sourceAddress.pathname.replace( /\/$/, '' )
		: '';
	const copy = manual
		? {
				title: __( 'Share a login' ),
				description: sprintf(
					/* translators: %s is the address of the site being migrated. */
					__( 'Enter your WordPress admin login so our team can temporarily access %s.' ),
					sourceLabel
				),
			}
		: {
				title: __( 'Our team needs access to your site' ),
				description: sourceLabel
					? sprintf(
							/* translators: %s is the address of the site being migrated. */
							__(
								'You’ll go to your WordPress admin on %s to approve it, then come straight back here.'
							),
							sourceLabel
						)
					: undefined,
			};
	const authorizing = activeAction === 'authorize' || activeAction === 'complete-authorization';
	const connecting = authorizing ? __( 'Connecting to your site…' ) : '';
	const help = source && (
		<Text>
			{ __( 'Need help?' ) }{ ' ' }
			<Button
				__next40pxDefaultSize
				variant="link"
				isBusy={ activeAction === 'help' }
				disabled={ busy }
				onClick={ () =>
					void run( 'help', async () => {
						if ( ! ( await ensurePending() ) ) {
							return;
						}
						await openTicket( resolvedSource.current ?? source, 'help_requested' );
						await finish();
					} )
				}
			>
				{ __( 'Have our team email you' ) }
			</Button>
		</Text>
	);

	return (
		<MigrationSplitLayout
			{ ...copy }
			sourceAddress={ sourceLabel }
			back={ { label: __( 'Back' ), onClick: goBack, disabled: busy } }
			topAction={ help }
		>
			{ ! source && (
				<Notice
					variant="error"
					title={ __(
						'We couldn’t find a valid source site for this migration. Return to the migration overview for help.'
					) }
				/>
			) }
			{ error && <Notice variant="error" title={ error } /> }
			{ ! manual ? (
				<Stack direction="column" gap="md" className="wordpress-migration__actions">
					<Button
						__next40pxDefaultSize
						variant="primary"
						onClick={ () => chooseAccess( 'authorize' ) }
						isBusy={ authorizing }
						disabled={ busy || ! source }
					>
						{ connecting || __( 'Approve access' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="secondary"
						disabled={ busy || ! source }
						isBusy={ activeAction === 'share' }
						onClick={ () => chooseAccess( 'share' ) }
					>
						{ __( 'Share a login instead' ) }
					</Button>
				</Stack>
			) : (
				<form onSubmit={ submit }>
					<Stack direction="column" gap="lg">
						<TextControl
							__next40pxDefaultSize
							label={ __( 'WordPress admin username' ) }
							value={ username }
							onChange={ ( value ) => {
								setUsername( value );
								resetCredentialError();
							} }
							disabled={ busy }
							required
						/>
						<InputControl
							__next40pxDefaultSize
							label={ __( 'Password' ) }
							type={ isPasswordVisible ? 'text' : 'password' }
							autoComplete="off"
							value={ password }
							onChange={ ( value = '' ) => {
								setPassword( value );
								resetCredentialError();
							} }
							disabled={ busy }
							required
							suffix={
								<InputControlSuffixWrapper>
									<Button
										icon={ isPasswordVisible ? unseen : seen }
										label={ isPasswordVisible ? __( 'Hide password' ) : __( 'Show password' ) }
										onClick={ () => setIsPasswordVisible( ! isPasswordVisible ) }
										disabled={ busy }
									/>
								</InputControlSuffixWrapper>
							}
						/>
						{ isAddingNotes ? (
							<TextareaControl
								label={ __(
									'Share any other details that will help us access your site for the migration.'
								) }
								help={ __(
									"Please don't share any passwords or secure information in this field. We'll reach out to collect that information if you have any additional credentials to access your site."
								) }
								maxLength={ 1000 }
								value={ notes }
								onChange={ setNotes }
								disabled={ busy }
							/>
						) : (
							<div>
								<Button variant="link" onClick={ () => setIsAddingNotes( true ) }>
									{ __( 'Add special instructions' ) }
								</Button>
							</div>
						) }
						<Stack direction="column" gap="md" className="wordpress-migration__actions">
							<Button
								__next40pxDefaultSize
								type="submit"
								variant="primary"
								isBusy={ activeAction === 'submit' }
								disabled={ busy }
							>
								{ loginFailed ? __( 'Continue anyway' ) : __( 'Continue' ) }
							</Button>
						</Stack>
					</Stack>
				</form>
			) }
			<VisuallyHidden role="status">{ connecting }</VisuallyHidden>
		</MigrationSplitLayout>
	);
}

export default function SiteMigrationOverviewShareAccessScreen( {
	siteSlug,
}: {
	siteSlug: string;
} ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: migration } = useSuspenseQuery( siteWordPressMigrationStatusQuery( site.ID ) );
	return (
		<ShareAccessForm
			key={ `${ site.ID }:${ migration.source_url }` }
			site={ site }
			sourceUrl={ migration.source_url ?? '' }
		/>
	);
}
