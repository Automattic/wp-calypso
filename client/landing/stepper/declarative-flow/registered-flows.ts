import config from '@automattic/calypso-config';
import {
	DOMAIN_FLOW,
	NEW_HOSTED_SITE_FLOW,
	TRANSFERRING_HOSTED_SITE_FLOW,
	DOMAIN_TRANSFER,
	HUNDRED_YEAR_DOMAIN_TRANSFER,
	SITE_MIGRATION_FLOW,
	STATIC_SITE_IMPORT_FLOW,
	STATIC_SITE_IMPORT_PREVIEW_FLOW,
	TRY_THEME_FLOW,
	WORDPRESS_MIGRATION_FLOW,
	ENTREPRENEUR_FLOW,
	ONBOARDING_FLOW,
	HUNDRED_YEAR_DOMAIN_FLOW,
	EXAMPLE_FLOW,
	AI_SITE_BUILDER_FLOW,
	AI_SITE_BUILDER_ONBOARDING_FLOW,
	AI_SITE_BUILDER_SPEC_FLOW,
	ONBOARDING_UNIFIED_FLOW,
	DOMAIN_AND_PLAN_FLOW,
	PLAN_UPGRADE_FLOW,
	ART_PROMO_FLOW,
	DIRECT_TO_CART_FLOW,
	WRITE_ON_FLOW,
	WRITE_NEW_SITE_FLOW,
	EDUCATION_FLOW,
	STUDENT_FLOW,
	LAUNCH_SITE_FLOW,
} from '@automattic/onboarding';
import type { Flow, FlowV2 } from '../declarative-flow/internals/types';

const availableFlows: Record< string, () => Promise< { default: FlowV2< any > } > > = {
	[ NEW_HOSTED_SITE_FLOW ]: () =>
		import(
			/* webpackChunkName: "new-hosted-site-flow" */ './flows/new-hosted-site-flow/new-hosted-site-flow'
		),

	[ DIRECT_TO_CART_FLOW ]: () =>
		import( /* webpackChunkName: "direct-to-cart-flow" */ './flows/direct-to-cart/direct-to-cart' ),

	[ EDUCATION_FLOW ]: () =>
		import( /* webpackChunkName: "education-flow" */ './flows/education/education' ),

	[ STUDENT_FLOW ]: () =>
		import( /* webpackChunkName: "student-flow" */ './flows/student/student' ),

	[ ONBOARDING_FLOW ]: () =>
		import( /* webpackChunkName: "onboarding-flow" */ './flows/onboarding/onboarding' ),

	[ SITE_MIGRATION_FLOW ]: () =>
		import(
			/* webpackChunkName: "site-migration-flow" */ './flows/site-migration-flow/site-migration-flow'
		),

	[ EXAMPLE_FLOW ]: () =>
		import( /* webpackChunkName: "example-flow" */ './flows/00-example-flow/example' ),

	[ ONBOARDING_UNIFIED_FLOW ]: () =>
		import(
			/* webpackChunkName: "onboarding-unified-flow" */ './flows/onboarding-unified/onboarding-unified'
		),

	[ DOMAIN_FLOW ]: () => import( /* webpackChunkName: "domain-flow" */ './flows/domain/domain' ),

	[ AI_SITE_BUILDER_SPEC_FLOW ]: () =>
		import(
			/* webpackChunkName: "ai-site-builder-spec-flow" */ './flows/ai-site-builder-spec/ai-site-builder-spec'
		),

	[ WORDPRESS_MIGRATION_FLOW ]: () =>
		import(
			/* webpackChunkName: "wordpress-migration-flow" */ './flows/wordpress-migration-flow/wordpress-migration-flow'
		),

	[ PLAN_UPGRADE_FLOW ]: () =>
		import( /* webpackChunkName: "plan-upgrade-flow" */ './flows/plan-upgrade/plan-upgrade' ),

	[ ART_PROMO_FLOW ]: () =>
		import( /* webpackChunkName: "artpromo-flow" */ './flows/artpromo/artpromo' ),

	[ WRITE_ON_FLOW ]: () =>
		import( /* webpackChunkName: "write-on-flow" */ './flows/write-on/write-on' ),

	[ WRITE_NEW_SITE_FLOW ]: () =>
		import( /* webpackChunkName: "write-new-site-flow" */ './flows/write-new-site/write-new-site' ),

	[ LAUNCH_SITE_FLOW ]: () =>
		import( /* webpackChunkName: "launch-site-flow" */ './flows/launch-site/launch-site' ),
};

/**
 * These flows use FlowV1 API. Which is deprecated and they should be upgraded to FlowV2.
 */
export const deprecatedV1Flows: Record< string, () => Promise< { default: Flow } > > = {
	'site-setup': () =>
		import( /* webpackChunkName: "site-setup-flow" */ './flows/site-setup-flow/site-setup-flow' ),

	'copy-site': () =>
		import( /* webpackChunkName: "copy-site-flow" */ './flows/copy-site/copy-site' ),

	newsletter: () =>
		import( /* webpackChunkName: "newsletter-flow" */ './flows/newsletter/newsletter' ),

	[ ENTREPRENEUR_FLOW ]: () =>
		import(
			/* webpackChunkName: "entrepreneur-flow" */ './flows/entrepreneur-flow/entrepreneur-flow'
		),

	'update-design': () =>
		import( /* webpackChunkName: "update-design-flow" */ './flows/update-design/update-design' ),

	[ DOMAIN_AND_PLAN_FLOW ]: () =>
		import(
			/* webpackChunkName: "domain-and-plan-flow" */ './flows/domain-and-plan/domain-and-plan'
		),

	build: () => import( /* webpackChunkName: "build-flow" */ './flows/build/build' ),

	[ TRANSFERRING_HOSTED_SITE_FLOW ]: () =>
		import(
			/* webpackChunkName: "transferring-hosted-site-flow" */ './flows/transferring-hosted-site-flow/transferring-hosted-site-flow'
		),

	[ DOMAIN_TRANSFER ]: () =>
		import( /* webpackChunkName: "domain-transfer" */ './flows/domain-transfer/domain-transfer' ),

	[ 'plugin-bundle' ]: () =>
		import(
			/* webpackChunkName: "plugin-bundle-flow" */ './flows/plugin-bundle-flow/plugin-bundle-flow'
		),

	[ 'hundred-year-plan' ]: () =>
		import(
			/* webpackChunkName: "hundred-year-plan" */ './flows/hundred-year-plan/hundred-year-plan'
		),

	'domain-user-transfer': () =>
		import(
			/* webpackChunkName: "domain-user-transfer-flow" */ './flows/domain-user-transfer/domain-user-transfer'
		),
};

const aiSiteBuilderFlows: Record< string, () => Promise< { default: FlowV2< any > } > > =
	config.isEnabled( 'calypso/ai-site-builder-flow' )
		? {
				[ AI_SITE_BUILDER_FLOW ]: () => import( './flows/ai-site-builder/ai-site-builder' ),
			}
		: {};

const staticSiteImportFlow: Record< string, () => Promise< { default: FlowV2< any > } > > =
	config.isEnabled( 'migration/non-wordpress-source' )
		? {
				[ STATIC_SITE_IMPORT_FLOW ]: () =>
					import(
						/* webpackChunkName: "static-site-import-flow" */ './flows/static-site-import-flow/static-site-import-flow'
					),
				[ STATIC_SITE_IMPORT_PREVIEW_FLOW ]: () =>
					import(
						/* webpackChunkName: "static-site-import-preview-flow" */ './flows/static-site-import-preview-flow/static-site-import-preview-flow'
					),
			}
		: {};

// "Try this theme" from the theme showcase.
const tryThemeFlow: Record< string, () => Promise< { default: FlowV2< any > } > > = {
	[ TRY_THEME_FLOW ]: () =>
		import( /* webpackChunkName: "try-theme-flow" */ './flows/try-theme/try-theme' ),
};

const aiSiteBuilderOnboardingFlows: Record< string, () => Promise< { default: FlowV2< any > } > > =
	{
		[ AI_SITE_BUILDER_ONBOARDING_FLOW ]: () =>
			import(
				/* webpackChunkName: "ai-site-builder-onboarding-flow" */ './flows/ai-site-builder-onboarding/ai-site-builder-onboarding'
			),
	};

const hundredYearDomainFlow: Record< string, () => Promise< { default: Flow } > > = {
	[ HUNDRED_YEAR_DOMAIN_FLOW ]: () =>
		import(
			/* webpackChunkName: "hundred-year-domain" */ './flows/hundred-year-domain/hundred-year-domain'
		),
	[ HUNDRED_YEAR_DOMAIN_TRANSFER ]: () =>
		import(
			/* webpackChunkName: "hundred-year-domain-transfer" */ './flows/hundred-year-domain-transfer/hundred-year-domain-transfer'
		),
};

export default {
	...availableFlows,
	...deprecatedV1Flows,
	...hundredYearDomainFlow,
	...aiSiteBuilderFlows,
	...aiSiteBuilderOnboardingFlows,
	...staticSiteImportFlow,
	...tryThemeFlow,
};
