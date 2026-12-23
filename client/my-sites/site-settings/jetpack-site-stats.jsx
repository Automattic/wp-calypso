import { Button, FoldableCard } from '@automattic/components';
import { ToggleControl } from '@wordpress/components';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect, useSelector } from 'react-redux';
import QueryJetpackConnection from 'calypso/components/data/query-jetpack-connection';
import FormFieldset from 'calypso/components/forms/form-fieldset';
import FormLegend from 'calypso/components/forms/form-legend';
import FormSettingExplanation from 'calypso/components/forms/form-setting-explanation';
import { PanelCard, PanelCardHeading } from 'calypso/components/panel';
import SupportInfo from 'calypso/components/support-info';
import { useStatsAdminUrl } from 'calypso/dashboard/sites/hooks/use-stats-admin-url';
import withSiteRoles from 'calypso/data/site-roles/with-site-roles';
import JetpackModuleToggle from 'calypso/my-sites/site-settings/jetpack-module-toggle';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import getCurrentRouteParameterized from 'calypso/state/selectors/get-current-route-parameterized';
import isJetpackModuleActive from 'calypso/state/selectors/is-jetpack-module-active';
import isJetpackModuleUnavailableInDevelopmentMode from 'calypso/state/selectors/is-jetpack-module-unavailable-in-development-mode';
import isJetpackSiteInDevelopmentMode from 'calypso/state/selectors/is-jetpack-site-in-development-mode';
import { getSelectedSite, getSelectedSiteId } from 'calypso/state/ui/selectors';

class JetpackSiteStats extends Component {
	static defaultProps = {
		isSavingSettings: false,
		isRequestingSettings: true,
		fields: {},
	};

	onChangeToggleGroup = ( groupName, fieldName ) => {
		return () => {
			const { setFieldValue, path } = this.props;

			this.props.recordTracksEvent( 'calypso_site_stats_toggle_group_changed', {
				path,
				group: groupName,
				field: fieldName,
			} );

			let groupFields = this.getCurrentGroupFields( groupName );

			if ( groupFields.includes( fieldName ) ) {
				groupFields = groupFields.filter( ( field ) => field !== fieldName );
			} else {
				groupFields.push( fieldName );
			}

			setFieldValue( groupName, groupFields, true );
		};
	};

	getCurrentGroupFields( groupName ) {
		const { fields } = this.props;

		if ( ! fields[ groupName ] ) {
			return [];
		}
		return fields[ groupName ];
	}

	renderToggle( name, label, checked = null, onChange = null ) {
		const {
			fields,
			handleAutosavingToggle,
			isRequestingSettings,
			isSavingSettings,
			moduleUnavailable,
			statsModuleActive,
		} = this.props;

		if ( checked === null ) {
			checked = !! fields[ name ];
		}

		if ( onChange === null ) {
			onChange = handleAutosavingToggle( name );
		}

		// Admin users should always be able to access stats, so we don't want to enable the toggle for them.
		const isAdminToggleForStatsVisibilitySection = name === 'roles_administrator';

		return (
			<ToggleControl
				checked={ checked || isAdminToggleForStatsVisibilitySection }
				disabled={
					isRequestingSettings ||
					isSavingSettings ||
					moduleUnavailable ||
					! statsModuleActive ||
					isAdminToggleForStatsVisibilitySection
				}
				onChange={ onChange }
				key={ name }
				label={ label }
			/>
		);
	}

	render() {
		const { moduleUnavailable, siteId, siteRoles, statsModuleActive, statsUrl, translate } =
			this.props;

		const header = (
			<JetpackModuleToggle
				siteId={ siteId }
				moduleSlug="stats"
				label={ translate(
					'See detailed information about your traffic, likes, comments, and subscribers.'
				) }
				disabled={ moduleUnavailable }
			/>
		);

		return (
			<PanelCard className="site-settings__traffic-settings">
				<QueryJetpackConnection siteId={ siteId } />
				<PanelCardHeading>{ translate( 'Jetpack Stats' ) }</PanelCardHeading>
				<FoldableCard
					className="site-settings__foldable-card is-top-level"
					header={ header }
					clickableHeader
				>
					<FormFieldset>
						<SupportInfo
							text={ translate(
								'Displays information on your site activity, ' +
									'including visitors and popular posts or pages.'
							) }
							link="https://jetpack.com/support/wordpress-com-stats/"
						/>
						{ this.renderToggle(
							'admin_bar',
							translate( 'Put a chart of your recent views in the admin bar' )
						) }
						{ this.renderToggle( 'hide_smile', translate( 'Hide the stats smiley face image' ) ) }
						<FormSettingExplanation isIndented>
							{ translate( 'The image helps collect stats, but should work when hidden.' ) }
						</FormSettingExplanation>
					</FormFieldset>

					<FormFieldset>
						<FormLegend>{ translate( 'Count logged in page views from' ) }</FormLegend>
						{ siteRoles &&
							siteRoles.map( ( role ) =>
								this.renderToggle(
									'count_roles_' + role.name,
									role.display_name,
									this.getCurrentGroupFields( 'count_roles' ).includes( role.name ),
									this.onChangeToggleGroup( 'count_roles', role.name )
								)
							) }
					</FormFieldset>

					<FormFieldset>
						<FormLegend>{ translate( 'Allow stats reports to be viewed by' ) }</FormLegend>
						{ siteRoles &&
							siteRoles.map( ( role ) =>
								this.renderToggle(
									'roles_' + role.name,
									role.display_name,
									this.getCurrentGroupFields( 'roles' ).includes( role.name ),
									this.onChangeToggleGroup( 'roles', role.name )
								)
							) }
					</FormFieldset>
				</FoldableCard>
				{ statsModuleActive && (
					<Button href={ statsUrl }>{ translate( 'View your site stats' ) }</Button>
				) }
			</PanelCard>
		);
	}
}

const ConnectedJetpackSiteStats = connect(
	( state ) => {
		const siteId = getSelectedSiteId( state );
		const siteInDevMode = isJetpackSiteInDevelopmentMode( state, siteId );
		const moduleUnavailableInDevMode = isJetpackModuleUnavailableInDevelopmentMode(
			state,
			siteId,
			'stats'
		);
		const path = getCurrentRouteParameterized( state, siteId );

		return {
			siteId,
			statsModuleActive: isJetpackModuleActive( state, siteId, 'stats' ),
			moduleUnavailable: siteInDevMode && moduleUnavailableInDevMode,
			path,
		};
	},
	{
		recordTracksEvent,
	}
)( localize( withSiteRoles( JetpackSiteStats ) ) );

export default function JetpackSiteStatsWithStatsUrl( props ) {
	const site = useSelector( getSelectedSite );
	const statsUrl = useStatsAdminUrl( site );

	return <ConnectedJetpackSiteStats { ...props } statsUrl={ statsUrl } />;
}
