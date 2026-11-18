import {
	userPaymentMethodsQuery,
	userPaymentMethodSetBackupMutation,
	userPaymentMethodDeleteMutation,
	userPaymentMethodSetTaxInfoMutation,
} from '@automattic/api-queries';
import { localizeUrl } from '@automattic/i18n-utils';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
	Icon,
	ToggleControl,
	Button,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useResizeObserver } from '@wordpress/compose';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { info, caution as warning, payment, receipt } from '@wordpress/icons';
import { useState, useMemo } from 'react';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { useAppContext } from '../../../../../app/context';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { addPaymentMethodRoute, purchasesRoute } from '../../../../../app/router/me';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { PaymentMethodDeleteDialog } from '../../../../../billing/payment-methods/components/payment-method-delete-dialog';
import { PaymentMethodDetails } from '../../../../../billing/payment-methods/components/payment-method-details';
import { PaymentMethodEditDialog } from '../../../../../billing/payment-methods/components/payment-method-edit-dialog';
import { PaymentMethodImage } from '../../../../../billing/payment-methods/components/payment-method-image';
import { isCreditCard } from '../../../../../billing/payment-methods/utils/payment-method';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../../components/dataviews-empty-state-layout';
import EmptyState from '../../../../../components/empty-state';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { Text } from '../../../../../components/text';
import { adjustDataViewFieldsForWidth } from '../../../../../utils/dataviews-width';
import { formatCreditCardExpiry } from '../../../../../utils/datetime';
import type { StoredPaymentMethod } from '@automattic/api-core';
import type { View, Fields, SortDirection, Action } from '@wordpress/dataviews';

interface ChangeBackupArgs {
	paymentMethod: StoredPaymentMethod;
	isBackup: boolean;
}

const getPaymentMethodEventProperties = ( paymentMethod: StoredPaymentMethod ) => ( {
	payment_partner: paymentMethod.payment_partner,
	is_backup: paymentMethod.is_backup,
	is_expired: paymentMethod.is_expired,
} );

const paymentMethodWideFields = [ 'expiry', 'billing-address', 'backup', 'tax-info' ];
const paymentMethodDesktopFields = [ 'expiry', 'billing-address' ];
const paymentMethodMobileFields: string[] = [];
const defaultPerPage = 10;
const defaultSort = {
	field: 'type',
	direction: 'desc' as SortDirection,
};
const paymentMethodsDataView: View = {
	type: 'table',
	page: 1,
	search: '',
	perPage: defaultPerPage,
	titleField: 'title',
	showTitle: true,
	mediaField: 'type',
	showMedia: true,
	descriptionField: 'description',
	showDescription: true,
	fields: paymentMethodWideFields,
	sort: defaultSort,
	layout: {},
};

function getItemId( item: StoredPaymentMethod ): string {
	return item.stored_details_id;
}

export default function PaymentMethods() {
	const navigate = useNavigate();
	// Hosts without a `me` section scope Active upgrades to a site and link to it themselves.
	const supportsMe = Boolean( useAppContext().supports.me );
	const [ removeDialogPaymentMethod, setRemoveDialogPaymentMethod ] = useState<
		StoredPaymentMethod | undefined
	>();
	const [ editAddressDialogPaymentMethod, setEditDialogPaymentMethod ] = useState<
		StoredPaymentMethod | undefined
	>();
	const [ currentView, setView ] = useState( paymentMethodsDataView );
	const ref = useResizeObserver( ( entries ) => {
		const firstEntry = entries[ 0 ];
		if ( firstEntry ) {
			adjustDataViewFieldsForWidth( {
				width: firstEntry.contentRect.width,
				setView,
				wideFields: paymentMethodWideFields,
				desktopFields: paymentMethodDesktopFields,
				mobileFields: paymentMethodMobileFields,
			} );
		}
	} );
	const {
		data: paymentMethods = [],
		isLoading: isLoadingPaymentMethods,
		isSuccess: hasLoadedPaymentMethods,
		isRefetching: isUpdatingPaymentMethods,
	} = useQuery(
		userPaymentMethodsQuery( {
			expired: true,
		} )
	);
	const { mutate: setPaymentMethodBackup, isPending: isSettingPaymentMethodBackup } = useMutation(
		userPaymentMethodSetBackupMutation()
	);
	const { mutate: deletePaymentMethod, isPending: isDeletingPaymentMethod } = useMutation(
		withSnackbar( userPaymentMethodDeleteMutation(), {
			success: __( 'Payment method deleted.' ),
			error: __( 'Failed to delete payment method.' ),
		} )
	);
	const { mutate: setPaymentMethodTaxInfo } = useMutation(
		withSnackbar( userPaymentMethodSetTaxInfoMutation(), {
			success: __( 'Billing address updated.' ),
			error: { source: 'server' },
		} )
	);
	const { recordTracksEvent } = useAnalytics();
	// Only a successful response can tell that there is nothing to list.
	const isEmpty = hasLoadedPaymentMethods && paymentMethods.length === 0;
	const recordActionClick = (
		paymentMethod: StoredPaymentMethod,
		action: string,
		source: 'actions-menu' | 'toggle' = 'actions-menu'
	) => {
		recordTracksEvent( 'calypso_dashboard_payment_method_action_click', {
			...getPaymentMethodEventProperties( paymentMethod ),
			action,
			source,
		} );
	};
	const changePaymentMethodBackup = ( {
		paymentMethod,
		isBackup,
		source,
	}: {
		paymentMethod: StoredPaymentMethod;
		isBackup: boolean;
		source: 'actions-menu' | 'toggle';
	} ) => {
		recordActionClick( paymentMethod, isBackup ? 'enable-backup' : 'disable-backup', source );
		// Unlike the click event above, these describe the state being saved, not
		// the state the payment method was in when the user acted.
		const eventProperties = {
			...getPaymentMethodEventProperties( paymentMethod ),
			is_backup: isBackup,
		};
		setPaymentMethodBackup(
			{ ...paymentMethod, is_backup: isBackup },
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_payment_method_set_backup', eventProperties );
				},
				onError: ( error ) => {
					recordTracksEvent( 'calypso_dashboard_payment_method_set_backup_failure', {
						...eventProperties,
						error_message: error.message,
					} );
				},
			}
		);
	};
	const paymentMethodFields = getFields( {
		isUpdatingPaymentMethods,
		isSettingPaymentMethodBackup,
		onChangeBackup: ( { paymentMethod, isBackup }: ChangeBackupArgs ) =>
			changePaymentMethodBackup( { paymentMethod, isBackup, source: 'toggle' } ),
	} );
	const { data: filteredPaymentMethods, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( paymentMethods, currentView, paymentMethodFields );
	}, [ paymentMethods, currentView, paymentMethodFields ] );
	const actions: Action< StoredPaymentMethod >[] = [
		{
			id: 'enable-backup',
			label: __( 'Use as backup payment method' ),
			isEligible: ( item: StoredPaymentMethod ) => {
				if ( isSettingPaymentMethodBackup ) {
					return false;
				}
				return isCreditCard( item ) && ! item.is_backup;
			},
			callback: ( items ) => {
				const item = items[ 0 ];
				changePaymentMethodBackup( {
					paymentMethod: item,
					isBackup: true,
					source: 'actions-menu',
				} );
			},
		},
		{
			id: 'disable-backup',
			label: __( 'Stop using as backup payment method' ),
			isEligible: ( item: StoredPaymentMethod ) => {
				if ( isSettingPaymentMethodBackup ) {
					return false;
				}
				return item.is_backup;
			},
			callback: ( items ) => {
				const item = items[ 0 ];
				changePaymentMethodBackup( {
					paymentMethod: item,
					isBackup: false,
					source: 'actions-menu',
				} );
			},
		},
		{
			id: 'edit-billing-address',
			label: __( 'Edit billing information' ),
			callback: ( items ) => {
				const item = items[ 0 ];
				recordActionClick( item, 'edit-billing-address' );
				setEditDialogPaymentMethod( item );
			},
		},
		{
			id: 'remove',
			label: __( 'Remove payment method' ),
			isEligible: () => {
				return ! isDeletingPaymentMethod;
			},
			callback: ( items ) => {
				const item = items[ 0 ];
				recordActionClick( item, 'remove' );
				setRemoveDialogPaymentMethod( item );
			},
		},
	];

	return (
		<PageLayout
			size="large"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Payment methods' ) }
					description={ __( 'Manage your saved payment methods and billing information.' ) }
					actions={
						isEmpty ? null : (
							<Button
								__next40pxDefaultSize
								variant="primary"
								onClick={ () => {
									recordTracksEvent( 'calypso_dashboard_payment_method_add_click' );
									navigate( { to: addPaymentMethodRoute.to } );
								} }
							>
								{ __( 'Add payment method' ) }
							</Button>
						)
					}
				/>
			}
		>
			<div ref={ ref }>
				{ ! isLoadingPaymentMethods && <PerformanceTrackerStop /> }
				{ isEmpty ? (
					<DataViewsEmptyStateLayout
						title={ __( 'Add your first payment method' ) }
						description={ __( 'Pay for plans, domains, and renewals with a saved card.' ) }
					>
						<EmptyState.ActionList>
							<EmptyState.ActionItem
								title={ __( 'Add payment method' ) }
								description={ __( 'Save a credit or debit card.' ) }
								decoration={ <Icon icon={ payment } size={ 24 } /> }
								actions={
									<Button
										variant="primary"
										onClick={ () => {
											recordTracksEvent(
												'calypso_dashboard_payment_method_empty_state_action_click',
												{ action: 'add-payment-method' }
											);
											navigate( { to: addPaymentMethodRoute.to } );
										} }
										size="compact"
										__next40pxDefaultSize
									>
										{ __( 'Add payment method' ) }
									</Button>
								}
							/>
							{ supportsMe && (
								<EmptyState.ActionItem
									title={ __( 'Active upgrades' ) }
									description={ __( 'See the plans and purchases on your account.' ) }
									decoration={ <Icon icon={ receipt } size={ 24 } /> }
									actions={
										<RouterLinkButton
											variant="secondary"
											to={ purchasesRoute.fullPath }
											onClick={ () =>
												recordTracksEvent(
													'calypso_dashboard_payment_method_empty_state_action_click',
													{ action: 'view-active-upgrades' }
												)
											}
											size="compact"
											__next40pxDefaultSize
										>
											{ __( 'View active upgrades' ) }
										</RouterLinkButton>
									}
								/>
							) }
						</EmptyState.ActionList>
					</DataViewsEmptyStateLayout>
				) : (
					<DataViewsCard>
						<DataViews
							isLoading={ isLoadingPaymentMethods }
							data={ filteredPaymentMethods ?? [] }
							fields={ paymentMethodFields }
							view={ currentView }
							onChangeView={ setView }
							defaultLayouts={ { table: {} } }
							getItemId={ getItemId }
							paginationInfo={ paginationInfo }
							actions={ actions }
							empty={
								// Without a search the list is only empty when the request failed.
								currentView.search ? (
									<DataViewsEmptyStateLayout
										isBorderless
										title={ __( 'No payment methods match your search' ) }
										description={ __( 'Try a different search term.' ) }
									/>
								) : undefined
							}
						/>
					</DataViewsCard>
				) }
				{ ! isDeletingPaymentMethod && editAddressDialogPaymentMethod && (
					<PaymentMethodEditDialog
						paymentMethod={ editAddressDialogPaymentMethod }
						onCancel={ () => {
							recordTracksEvent(
								'calypso_dashboard_payment_method_edit_billing_address_cancel_click',
								getPaymentMethodEventProperties( editAddressDialogPaymentMethod )
							);
							setEditDialogPaymentMethod( undefined );
						} }
						onConfirm={ ( data ) => {
							const eventProperties = getPaymentMethodEventProperties(
								editAddressDialogPaymentMethod
							);
							recordTracksEvent(
								'calypso_dashboard_payment_method_edit_billing_address_save_click',
								eventProperties
							);
							setPaymentMethodTaxInfo( data, {
								onSuccess: () => {
									recordTracksEvent(
										'calypso_dashboard_payment_method_edit_billing_address',
										eventProperties
									);
								},
								onError: ( error ) => {
									recordTracksEvent(
										'calypso_dashboard_payment_method_edit_billing_address_failure',
										{ ...eventProperties, error_message: error.message }
									);
								},
							} );
							setEditDialogPaymentMethod( undefined );
						} }
					/>
				) }
				{ ! isDeletingPaymentMethod && removeDialogPaymentMethod && (
					<PaymentMethodDeleteDialog
						isVisible={ Boolean( removeDialogPaymentMethod ) }
						paymentMethod={ removeDialogPaymentMethod }
						onConfirm={ () => {
							const eventProperties = getPaymentMethodEventProperties( removeDialogPaymentMethod );
							recordTracksEvent(
								'calypso_dashboard_payment_method_delete_confirm_click',
								eventProperties
							);
							deletePaymentMethod( removeDialogPaymentMethod.stored_details_id, {
								onSuccess: () => {
									recordTracksEvent( 'calypso_dashboard_payment_method_delete', eventProperties );
								},
								onError: ( error ) => {
									recordTracksEvent( 'calypso_dashboard_payment_method_delete_failure', {
										...eventProperties,
										error_message: error.message,
									} );
								},
							} );
							setRemoveDialogPaymentMethod( undefined );
						} }
						onCancel={ () => {
							recordTracksEvent(
								'calypso_dashboard_payment_method_delete_cancel_click',
								getPaymentMethodEventProperties( removeDialogPaymentMethod )
							);
							setRemoveDialogPaymentMethod( undefined );
						} }
					/>
				) }
			</div>
		</PageLayout>
	);
}

function getFields( {
	isUpdatingPaymentMethods,
	isSettingPaymentMethodBackup,
	onChangeBackup,
}: {
	isUpdatingPaymentMethods: boolean;
	isSettingPaymentMethodBackup: boolean;
	onChangeBackup: ( args: ChangeBackupArgs ) => void;
} ): Fields< StoredPaymentMethod > {
	return [
		{
			id: 'type',
			label: __( 'Payment method type' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: StoredPaymentMethod } ) => {
				return (
					item.stored_details_id + ' ' + item.payment_partner + ' ' + ( item.payment_type ?? '' )
				);
			},
			render: ( { item }: { item: StoredPaymentMethod } ) => {
				return <PaymentMethodIcon paymentMethod={ item } />;
			},
		},
		{
			id: 'title',
			label: __( 'Payment method' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: StoredPaymentMethod } ) => {
				return item.name;
			},
			render: ( { item }: { item: StoredPaymentMethod } ) => {
				return <PaymentMethodTitle paymentMethod={ item } />;
			},
		},
		{
			id: 'description',
			label: __( 'Description' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: StoredPaymentMethod } ) => {
				return `${ item.payment_partner } ${ item.email ?? '' } ${
					isCreditCard( item ) ? `${ item.card_type } ${ item.card_last_4 }` : ''
				}`;
			},
			render: ( { item }: { item: StoredPaymentMethod } ) => {
				return <PaymentMethodDetails paymentMethod={ item } />;
			},
		},
		{
			id: 'expiry',
			label: __( 'Expires' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: StoredPaymentMethod } ) => {
				return item.expiry
					? `${ item.expiry } ${ item.is_expired ? __( 'Credit card expired' ) : '' }`
					: 'does-not-expire';
			},
			render: ( { item }: { item: StoredPaymentMethod } ) => {
				return <PaymentMethodExpiry paymentMethod={ item } />;
			},
		},
		{
			id: 'backup',
			label: __( 'Use as backup' ),
			header: (
				<>
					{ __( 'Use as backup' ) }
					<a
						href={ localizeUrl( 'https://wordpress.com/support/payment/#backup-payment-methods' ) }
						target="_blank"
						rel="noreferrer"
					>
						<Icon icon={ info } size={ 24 } />
					</a>
				</>
			),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: StoredPaymentMethod } ) => {
				return item.is_backup ? 'is-backup' : 'is-not-backup';
			},
			render: ( { item }: { item: StoredPaymentMethod } ) => {
				return (
					<ToggleControl
						__nextHasNoMarginBottom
						label=""
						checked={ item.is_backup }
						disabled={
							! isCreditCard( item ) || isSettingPaymentMethodBackup || isUpdatingPaymentMethods
						}
						onChange={ () => {
							onChangeBackup( { paymentMethod: item, isBackup: ! item.is_backup } );
						} }
					/>
				);
			},
		},
		{
			id: 'billing-address',
			label: __( 'Billing information' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: StoredPaymentMethod } ) => {
				return item.tax_location
					? `${ item.tax_location.organization ?? '' } ${ item.tax_location.address ?? '' } ${
							item.tax_location.postal_code ?? ''
						} ${ item.tax_location.city ?? '' } ${ item.tax_location.subdivision_code ?? '' } ${
							item.tax_location.country_code ?? ''
						} ${ item.tax_location.is_for_business ? 'business-use' : '' }`
					: 'no-tax-information';
			},
			render: ( { item }: { item: StoredPaymentMethod } ) => {
				return item.tax_location ? (
					<Text>
						{ joinNonEmptyValues(
							', ',
							item.tax_location.postal_code,
							item.tax_location.city,
							item.tax_location.subdivision_code,
							item.tax_location.country_code
						) }
					</Text>
				) : (
					<HStack justify="flex-start">
						<Icon icon={ warning } size={ 16 } />
						<Text intent="warning">{ __( 'Missing information' ) }</Text>
					</HStack>
				);
			},
		},
	];
}

function PaymentMethodIcon( { paymentMethod }: { paymentMethod: StoredPaymentMethod } ) {
	if ( 'card_type' in paymentMethod && paymentMethod.card_type ) {
		return <PaymentMethodImage paymentMethodType={ paymentMethod.card_type } />;
	}

	return <PaymentMethodImage paymentMethodType={ paymentMethod.payment_partner } />;
}

function PaymentMethodTitle( { paymentMethod }: { paymentMethod: StoredPaymentMethod } ) {
	return <Text>{ paymentMethod.name }</Text>;
}

function PaymentMethodExpiry( { paymentMethod }: { paymentMethod: StoredPaymentMethod } ) {
	if ( 'card_type' in paymentMethod && paymentMethod.card_type ) {
		return (
			<VStack>
				<Text>
					{ sprintf(
						// translators: %(date)s: a formatted credit card expiration date, eg: 10/25
						__( 'Expires %(date)s' ),
						{
							// The use of `MM/YY` should not be localized as it is an ISO standard across credit card forms: https://en.wikipedia.org/wiki/ISO/IEC_7813
							date: formatCreditCardExpiry( new Date( paymentMethod.expiry ) ),
						}
					) }
				</Text>
				{ paymentMethod.is_expired && (
					<Text intent="warning">{ __( 'Credit card expired' ) }</Text>
				) }
			</VStack>
		);
	}

	return null;
}

function joinNonEmptyValues( joinString: string, ...values: ( string | undefined )[] ) {
	return values.filter( ( value ) => value && value?.length > 0 ).join( joinString );
}
