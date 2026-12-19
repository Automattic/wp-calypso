package _self.projects

import Settings
import _self.bashNodeScript
import _self.lib.utils.allBranchesExceptMergeQueue
import _self.lib.utils.excludeMergeQueueBranches
import _self.lib.utils.mergeTrunk
import _self.CalypsoE2ETestsBuildTemplate

import jetbrains.buildServer.configs.kotlin.*
import jetbrains.buildServer.configs.kotlin.v2019_2.*
import jetbrains.buildServer.configs.kotlin.v2019_2.buildFeatures.*
import jetbrains.buildServer.configs.kotlin.v2019_2.buildSteps.*
import jetbrains.buildServer.configs.kotlin.v2019_2.failureConditions.*
import jetbrains.buildServer.configs.kotlin.v2019_2.triggers.*
import jetbrains.buildServer.configs.kotlin.v2019_2.matrix

object WebApp : Project({
	id("WebApp")
	name = "Web app"

	buildType(RunAllUnitTests)
	buildType(CheckCodeStyleBranch)
	buildType(Translate)
	buildType(BuildDockerImage)
	buildType(PlaywrightTestPRMatrix)
	buildType(PreReleaseE2ETests)
	buildType(PlaywrightTestDashboardPRMatrix)
	buildType(PlaywrightTestA4APRMatrix)
	buildType(AuthenticationE2ETests)
	buildType(LoggedOutSignupContentBlockerE2ETests)
})

object BuildDockerImage : BuildType({
	uuid = "89fff49e-c79b-4e68-a012-a7ba405359b6"
	name = "Docker image"
	description = "Build the primary Docker image for Calypso which will be deployed to calypso.live (for PRs) or to production (on trunk)."

    data class EnvConfig(
        val label: String,
        val baseUrl: String = "https://calypso.live",
        val envQuery: String, // e.g. "" or "&env=jetpack"
        val qrEnv: String,    // e.g. "flags=oauth" or "env=jetpack&flags=oauth"
    )

    val imageBase = "registry.a8c.com/calypso/app"
	val commitImageExistsParam = "dockerImage.commitImageExists"

    val environments = listOf(
        EnvConfig(
            label = "WordPress.com Dashboard",
            envQuery = "&env=dashboard",
            qrEnv = "env=dashboard&flags=oauth",
        ),
        EnvConfig(
            label = "WordPress.com (/reader)",
            baseUrl = "https://calypso.live/reader",
            envQuery = "",
            qrEnv = "flags=oauth",
        ),
        EnvConfig(
            label = "Automattic for Agencies Dashboard",
            envQuery = "&env=dashboard-a4a",
            qrEnv = "env=dashboard-a4a&flags=oauth",
        ),
        EnvConfig(
            label = "Automattic for Agencies",
            envQuery = "&env=a8c-for-agencies",
            qrEnv = "env=a8c-for-agencies&flags=oauth",
        ),
        EnvConfig(
            label = "Jetpack Cloud",
            envQuery = "&env=jetpack",
            qrEnv = "env=jetpack&flags=oauth",
        ),
    )

    // Emoji are written as HTML character references because TeamCity mangles non-ASCII
    // characters in build scripts.
    val linksBlock = buildString {
        appendLine("<h2>&#x1F9D0; Test on Calypso Live &#x26C5;</h2>")
        appendLine()
        appendLine("| Environment | &#x1F517; |")
        appendLine("| - | - |")
        environments.forEach { env ->
            val url = "${env.baseUrl}?image=$imageBase:build-%build.number%${env.envQuery}"
            appendLine("| ${env.label} | [live link]($url) |")
        }
    }

	params {
		text("cache_mode", "seed", label = "Docker build cache mode", description = "How the main Docker build sources warm caches. Allowed values: base, seed, none.", allowEmpty = false)
		text("base_image", "registry.a8c.com/calypso/base:latest", label = "Base docker image", description = "Base docker image", allowEmpty = false)
		text("cache_seed_image", "registry.a8c.com/calypso/cache-seed:latest", label = "Cache seed image", description = "Cache-only image used when cache_mode=seed", allowEmpty = false)
		text("base_image_publish_tag", "latest", label = "Tag to use for the published base image", description = "Base docker image tag", allowEmpty = false)
		checkbox(
			name = "UPDATE_BASE_IMAGE_CACHE",
			value = "false",
			label = "Update the base image from the cache.",
			description = "Updates the base image by copying .cache files from the current build. This applies only when cache_mode=base.",
			checked = "true",
			unchecked = "false"
		)
		checkbox(
			name = "PROFILE",
			value = "false",
			label = "Enable profiling",
			description = "Enables webpack progress and filesystem cache profiling inside the Docker build.",
			checked = "true",
			unchecked = "false"
		)
		param("env.WEBPACK_CACHE_INVALIDATED", "false")
	}

	vcs {
		root(Settings.WpCalypso)
		cleanCheckout = true
	}

	// Normally, this build can be triggered via snapshot dependencies, such as
	// the e2e tests. If those builds don't run (e.g. if they're disabled for certain
	// directories), then we still want the docker image to be triggered for the
	// deploy system. This build chain sends requests to missioncontrol which start
	// different aspects of the deploy system. So the entire deploy system depends
	// on this build getting triggered either here or via snapshot dependencies.
	triggers {
		vcs {
			branchFilter = """
				+:*
				-:pull*
			""".trimIndent()
		}
	}

	steps {
		script {
			name = "Webhook Start"
			conditions {
				equals("teamcity.build.branch.is_default", "true")
			}
			scriptContent = """
				#!/usr/bin/env bash

				payload=${'$'}(jq -n \
					--arg action "start" \
					--arg commit "${Settings.WpCalypso.paramRefs.buildVcsNumber}" \
					--arg branch "%teamcity.build.branch%" \
					'{action: ${'$'}action, commit: ${'$'}commit, branch: ${'$'}branch}' \
				)
				signature=`echo -n "%teamcity.build.id%" | openssl sha256 -hmac "%mc_auth_secret%" | sed 's/^.* //'`

				curl -s -X POST -d "${'$'}payload" -H "TEAMCITY-SIGNATURE: ${'$'}signature" "%mc_teamcity_webhook%calypso/?build_id=%teamcity.build.id%"
			"""
		}

		script {
			name = "Reuse existing commit image"
			conditions {
				equals("teamcity.build.branch.is_default", "true")
			}
			scriptContent = """
				#!/usr/bin/env bash
				set -euo pipefail

				commit_image="$imageBase:commit-${Settings.WpCalypso.paramRefs.buildVcsNumber}"
				build_image="$imageBase:build-%build.number%"
				latest_image="$imageBase:latest"

				if ! docker manifest inspect "${'$'}commit_image" > /dev/null 2>&1; then
					echo "No existing Docker image found for ${'$'}commit_image."
					exit 0
				fi

				echo "Reusing existing Docker image for ${Settings.WpCalypso.paramRefs.buildVcsNumber}: ${'$'}commit_image"

				docker pull "${'$'}commit_image"
				docker tag "${'$'}commit_image" "${'$'}build_image"
				docker tag "${'$'}commit_image" "${'$'}latest_image"
				docker push "${'$'}build_image"

				echo "##teamcity[setParameter name='$commitImageExistsParam' value='true']"
				echo "##teamcity[buildStatus status='SUCCESS' text='Reused existing Docker image for this commit']"
			"""
		}

		script {
			name = "Post PR comment"
			conditions {
				doesNotEqual("teamcity.build.branch.is_default", "true")
			}
			scriptContent = """
				#!/usr/bin/env bash

				export GH_TOKEN="%matticbot_oauth_token%"
				chmod +x ./bin/add-pr-comment.sh
				./bin/add-pr-comment.sh "%teamcity.build.branch%" "calypso-live" <<- EOF || true
				Calypso Live links are being generated...
				Please wait a few minutes until the Docker image is built.
				EOF
			"""
		}

		// We want calypso.live and Calypso e2e tests to run even if there's a merge conflict,
		// just to keep things going. However, if we can merge, the webpack cache
		// can be better utilized, since it's kept up-to-date for trunk commits.
		// Note that this only happens on non-trunk
		mergeTrunk( skipIfConflict = true )

		script {
			name = "Check Docker workspace COPY globs"
			conditions {
				doesNotEqual(commitImageExistsParam, "true")
			}
			scriptContent = """
				#!/usr/bin/env bash
				node ./bin/check-docker-workspace-copy-globs.mjs
			"""
			dockerImage = "%docker_image_e2e%"
			dockerRunParameters = "-u %env.UID%"
			dockerImagePlatform = ScriptBuildStep.ImagePlatform.Linux
		}

		val commonArgs = """
			--label com.a8c.image-builder=teamcity
			--label com.a8c.build-id=%teamcity.build.id%
			--build-arg workers=32
			--build-arg node_memory=16384
			--build-arg cache_mode=%cache_mode%
			--build-arg base_image=%base_image%
			--build-arg cache_seed_image=%cache_seed_image%
			--build-arg commit_sha=${Settings.WpCalypso.paramRefs.buildVcsNumber}
			--build-arg calypso_live_image=$imageBase:build-%build.number%
			--build-arg profile=%PROFILE%
			--build-arg is_default_branch=%teamcity.build.branch.is_default%
			--build-arg generate_cache_image=%UPDATE_BASE_IMAGE_CACHE%
		""".trimIndent().replace("\n"," ")

		dockerCommand {
			name = "Build docker image"
			conditions {
				doesNotEqual(commitImageExistsParam, "true")
			}
			commandType = build {
				source = file {
					path = "Dockerfile"
				}
				namesAndTags = """
					registry.a8c.com/calypso/app:build-%build.number%
					registry.a8c.com/calypso/app:commit-${Settings.WpCalypso.paramRefs.buildVcsNumber}
					registry.a8c.com/calypso/app:latest
				""".trimIndent()
				commandArgs = "--pull --label com.a8c.target=calypso-live $commonArgs"
			}
			param("dockerImage.platform", "linux")
		}

		dockerCommand {
			conditions {
				doesNotEqual(commitImageExistsParam, "true")
			}
			commandType = push {
				namesAndTags = """
					registry.a8c.com/calypso/app:build-%build.number%
					registry.a8c.com/calypso/app:commit-${Settings.WpCalypso.paramRefs.buildVcsNumber}
				""".trimIndent()
			}
		}

		script {
			name = "Webhook fail OR webhook done and push trunk tag for deploy"
			executionMode = BuildStep.ExecutionMode.ALWAYS
			conditions {
				equals("teamcity.build.branch.is_default", "true")
			}
			scriptContent = """
				#!/usr/bin/env bash

				ACTION="fail"
				SUCCESS=$(curl --silent -X GET -H "Content-Type: text/plain" https://teamcity.a8c.com/guestAuth/app/rest/builds/?locator=id:%teamcity.build.id% | grep -c 'status="SUCCESS"')
				if [ ${'$'}SUCCESS -eq 1 ]; then
					docker push "registry.a8c.com/calypso/app:latest"
					ACTION="done"
				fi

				payload=${'$'}(jq -n \
					--arg action "${'$'}ACTION" \
					--arg commit "${Settings.WpCalypso.paramRefs.buildVcsNumber}" \
					--arg branch "%teamcity.build.branch%" \
					'{action: ${'$'}action, commit: ${'$'}commit, branch: ${'$'}branch}' \
				)
				signature=`echo -n "%teamcity.build.id%" | openssl sha256 -hmac "%mc_auth_secret%" | sed 's/^.* //'`

				curl -s -X POST -d "${'$'}payload" -H "TEAMCITY-SIGNATURE: ${'$'}signature" "%mc_teamcity_webhook%calypso/?build_id=%teamcity.build.id%"
			"""
		}

		script {
			name = "Post PR comment with link"
			conditions {
				doesNotEqual("teamcity.build.branch.is_default", "true")
			}
			scriptContent = """
				#!/usr/bin/env bash

				export GH_TOKEN="%matticbot_oauth_token%"
				chmod +x ./bin/add-pr-comment.sh
				./bin/add-pr-comment.sh "%teamcity.build.branch%" "calypso-live" <<- EOF || true
				$linksBlock
				EOF
			""".trimIndent()
		}

		// TODO: Cache rebuilding is currently disabled. It takes a long time and
		// causes timeouts on trunk. It needs to run more quickly to be worth it.
		// For now, the cache will be rebuilt a couple times a day by the dedicated
		// cache build.

		// Conditions don't seem to support and/or, so we do this in a separate step.
		// Essentially, UPDATE_BASE_IMAGE_CACHE will remain false by default, but
		// if we're on trunk and get WEBPACK_CACHE_INVALIDATED set by the docker build,
		// then we can flip it to true to trigger the cache rebuild.
		// script {
		// 	name = "Set cache update"
		// 	conditions {
		// 		equals("env.WEBPACK_CACHE_INVALIDATED", "true")
		// 		equals("teamcity.build.branch.is_default", "true")
		// 	}
		// 	scriptContent = """
		// 		echo "##teamcity[setParameter name='UPDATE_BASE_IMAGE_CACHE' value='true']"
		// 	"""
		// }

		// This updates the base docker image when the webpack cache invalidates.
		// It does so by re-using the layers already generated above, and simply
		// copying the .cache directory as a new layer into the base image. On
		// trunk, this will update the latest base image for future builds.
		//
		// Runs after everything else to avoid blocking the deploy system or calypso.live.
		dockerCommand {
			name = "Rebuild cache image"
			conditions {
				doesNotEqual(commitImageExistsParam, "true")
				equals("cache_mode", "base")
				equals("UPDATE_BASE_IMAGE_CACHE", "true")
				equals("teamcity.build.branch.is_default", "true")
			}
			commandType = build {
				source = file {
					path = "Dockerfile"
				}
				namesAndTags = "registry.a8c.com/calypso/base:%base_image_publish_tag%"
				commandArgs = """
					--target update-base-cache
					--cache-from=registry.a8c.com/calypso/app:commit-${Settings.WpCalypso.paramRefs.buildVcsNumber},%base_image%
					$commonArgs
				""".trimIndent().replace("\n"," ")
			}
			param("dockerImage.platform", "linux")
		}

		dockerCommand {
			name = "Push cache image"
			conditions {
				doesNotEqual(commitImageExistsParam, "true")
				equals("cache_mode", "base")
				equals("UPDATE_BASE_IMAGE_CACHE", "true")
				equals("teamcity.build.branch.is_default", "true")
			}
			commandType = push {
				namesAndTags = "registry.a8c.com/calypso/base:%base_image_publish_tag%"
			}
		}
	}

	failureConditions {
		executionTimeoutMin = 20
	}

	features {
		perfmon {
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}

		commitStatusPublisher {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			publisher = github {
				githubUrl = "https://api.github.com"
				authType = personalToken {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
			}
		}
		notifications {
			notifierSettings = slackNotifier {
				connection = "PROJECT_EXT_11"
				sendTo = "#calypso"
				messageFormat = verboseMessageFormat {
					addChanges = true
					addStatusText = true
					addBranch = true
				}
			}
			branchFilter = """
				+:trunk
			""".trimIndent()
			buildFailedToStart = true
			buildFailed = true
			buildFinishedSuccessfully = true
			firstSuccessAfterFailure = true
			buildProbablyHanging = true
		}
	}
})

object RunAllUnitTests : BuildType({
	id("calypso_WebApp_Run_All_Unit_Tests")
	uuid = "beb75760-2786-472b-8909-ec33457bdece"
	name = "Unit tests"
	description = "Run unit tests (client + server + packages)"

	artifactRules = """
		test_results => test_results
		artifacts => artifacts
	""".trimIndent()

	params {
		// Unit tests don't exercise Playwright browsers, so avoid downloading them during yarn install.
		param("env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")
	}

	vcs {
		root(Settings.WpCalypso)
		cleanCheckout = true
	}

	steps {
		bashNodeScript {
			name = "Prepare environment"
			scriptContent = """
				export NODE_ENV="test"
				echo -n "Node version: " && node --version
				echo -n "Yarn version: " && yarn --version
				echo -n "NPM version: " && npm --version

				# Vitest and tsc read workspace packages from source, so skip the full
				# postinstall build; the packages that still need theirs are built below.
				export SKIP_CALYPSO_POSTINSTALL=true

				# Install modules
				${_self.yarn_install_cmd}

				# The "name" property refers to the code of the message (like YN0002).

				# Generate a JSON array of the errors we care about:
				# 1. Select warning YN0002 (Missing peer dependencies.)
				# 2. Select warning YN0004 (A dependency's install script was skipped without a decision.)
				#    Add it to `dependenciesMeta` in the root package.json, with `built: true` or `built: false`.
				# 3. Select warning ZN0060 (Invalid peer dependency.)
				# 4. Select warning YN0068 (A yarnrc.yml entry needs to be removed.)
				# 5. Select any errors which aren't code 0. (Which shows the error summary, not individual problems.)
				yarn_errors=${'$'}(cat "${'$'}yarn_out" | jq '[ .[] | select(.name == 2 or .name == 4 or .name == 60 or .name == 68 or (.type == "error" and .name != 0)) ]')

				num_errors=${'$'}(jq length <<< "${'$'}yarn_errors")
				if [ "${'$'}num_errors" -gt 0 ] ; then
					# Construct warning strings from the JSON array of yarn problems.
					err_string=${'$'}(jq '.[] | "Yarn error \(.displayName): \(.data)"' <<< "${'$'}yarn_errors")

					# Remove quotes which had to be added in the jq expression:
					err_string=${'$'}(sed 's/^"//g;s/"${'$'}//g' <<< "${'$'}err_string")

					# Escape values as needed for TeamCity: https://www.jetbrains.com/help/teamcity/service-messages.html#Escaped+values
					# Specifically, add | before every [, ], |, and '.
					err_string=${'$'}(sed "s/\([][|']\)/|\1/g" <<< "${'$'}err_string")

					# Output each yarn problem as a TeamCity service message for easier debugging.
					while read -r err ; do
						echo "##teamcity[message text='${'$'}err' status='ERROR']"
					done <<< "${'$'}err_string"

					# Quick plural handling because why not.
					if [ "${'$'}num_errors" -gt 1 ]; then s='s'; else s=''; fi

					echo "##teamcity[buildProblem description='${'$'}num_errors error${'$'}s occurred during yarn install.' identity='yarn_problem']"
					exit 1
				fi

				yarn build-packages:unit-tests
			"""
		}
		bashNodeScript {
			name = "Check for yarn.lock changes, duplicated packages and unverified resolutions"
			scriptContent = """
				function prevent_uncommitted_changes {
					DIRTY_FILES=${'$'}(git status --porcelain 2>/dev/null)
					if [ ! -z "${'$'}DIRTY_FILES" ]; then
						echo "Repository contains uncommitted changes: "
						echo "${'$'}DIRTY_FILES"
						echo "You need to checkout the branch, run 'yarn' and commit those files."
						return 1
					fi
				}

				function prevent_duplicated_packages {
					if ! DUPLICATED_PACKAGES=${'$'}(
						set +e
						yarn dedupe --check
					); then
						echo "Repository contains duplicated packages: "
						echo ""
						echo "${'$'}DUPLICATED_PACKAGES"
						echo ""
						echo "To fix them, you need to checkout the branch, run 'yarn dedupe',"
						echo "verify that the new packages work and commit the changes in 'yarn.lock'."
						return 1
					else
						echo "No duplicated packages found."
					fi
				}

				# Hardened mode fails on, or rewrites, yarn.lock entries whose version or dependencies the
				# registry wouldn't give. It can't run with `--immutable`, so a rewrite shows up as a diff.
				function prevent_unverified_resolutions {
					# Hardened mode ignores an npm entry's `::__archiveUrl=` (plain or URL-encoded), which can
					# point at any tarball, so allow no parameters except a patch entry's own.
					if ! node -e '
						const bad = require( "fs" ).readFileSync( "yarn.lock", "utf8" ).split( "\n" )
							.filter( ( line ) => line.startsWith( "  resolution: " ) )
							.filter( ( line ) => {
								try {
									const decoded = decodeURIComponent( line );
									const own = line.includes( "@patch:" ) ? decoded.slice( 0, decoded.lastIndexOf( "::" ) ) : decoded;
									return own.includes( "::" ) || decoded.includes( "__archiveUrl" );
								} catch {
									return true;
								}
							} );
						bad.forEach( ( line ) => console.log( line.trim() ) );
						process.exit( bad.length ? 1 : 0 );
					'; then
						echo "yarn.lock has resolutions with parameters the registry check can't verify, listed above."
						echo "Delete those entries from yarn.lock, run 'yarn' to regenerate them, and commit the result."
						return 1
					fi

					# It refetches all registry metadata, so skip it when Yarn's inputs are unchanged.
					if git diff --quiet refs/remotes/origin/trunk...HEAD -- yarn.lock .yarnrc.yml; then
						echo "yarn.lock and .yarnrc.yml are unchanged from trunk; skipping the resolution check."
						return 0
					fi

					if ! RESOLUTION_ERRORS=${'$'}(
						set +e
						YARN_ENABLE_HARDENED_MODE=1 yarn install --mode=update-lockfile 2>&1
					); then
						echo "yarn.lock doesn't match what the registry resolves: "
						echo ""
						echo "${'$'}RESOLUTION_ERRORS"
						echo ""
						echo "Delete the affected entries from yarn.lock, run 'yarn' to regenerate them, and commit the result."
						return 1
					fi

					# Plain `yarn` keeps locked entries as they are, so point at the command that rewrites them.
					if ! git diff --quiet -- yarn.lock; then
						echo "yarn.lock has entries whose dependencies differ from the registry's: "
						git --no-pager diff -- yarn.lock
						echo "Run 'YARN_ENABLE_HARDENED_MODE=1 yarn install --mode=update-lockfile' and commit the result."
						return 1
					fi

					echo "yarn.lock resolutions match the registry."
				}

				status=0
				prevent_unverified_resolutions || status=1
				prevent_uncommitted_changes || status=1
				prevent_duplicated_packages || status=1
				exit ${'$'}status
			""".trimIndent()
		}
		bashNodeScript {
			name = "Check DataViews changelog"
			scriptContent = """
				#!/usr/bin/env bash
				set -e

				# List files affected by the branch's commits
				CHANGES=${'$'}(git diff --name-only refs/remotes/origin/trunk...HEAD)

				# If there are changes within the DataViews package (excluding package.json),
				# ensure CHANGELOG.automattic.md has been updated too.
				if grep ^packages/dataviews/ <<< "${'$'}CHANGES" | grep -vq ^packages/dataviews/package.json; then
					if ! grep -q ^packages/dataviews/CHANGELOG.automattic.md <<< "${'$'}CHANGES"; then
						echo "ERROR: Changes to 'packages/dataviews' detected with no accompanying changelog entry."
						echo "Please document your changes in 'packages/dataviews/CHANGELOG.automattic.md'."
						exit 1
					fi
				fi
			""".trimIndent()
		}
		bashNodeScript {
			name = "Run parallelized tests"
			executionMode = BuildStep.ExecutionMode.RUN_ON_FAILURE
			scriptContent = "./bin/unit-test-suite.mjs"
		}
	}

	triggers {
		vcs {
			branchFilter = """
				+:*
				-:pull*
			""".trimIndent()
		}
	}

	failureConditions {
		executionTimeoutMin = 15
	}
	features {
		feature {
			type = "xml-report-plugin"
			param("xmlReportParsing.verboseOutput", "true")
		}
		perfmon {
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}
		commitStatusPublisher {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			publisher = github {
				githubUrl = "https://api.github.com"
				authType = personalToken {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
			}
		}

		notifications {
			notifierSettings = slackNotifier {
				connection = "PROJECT_EXT_11"
				sendTo = "#team-calypso-bot"
				messageFormat = simpleMessageFormat()
			}
			branchFilter = """
				+:trunk
				+:gh-readonly-queue/*
			""".trimIndent()
			buildFailedToStart = true
			buildFailed = true
			buildFinishedSuccessfully = true
			firstSuccessAfterFailure = true
			buildProbablyHanging = true
		}
	}
})

object CheckCodeStyleBranch : BuildType({
	id("calypso_WebApp_Check_Code_Style_Branch")
	uuid = "dfee7987-6bbc-4250-bb10-ef9dd7322bd2"
	name = "Code style"
	description = "Check code style"

	params {
		checkbox(
			name = "run_full_eslint",
			value = "false",
			label = "Run full eslint",
			description = "Run ESLint for all files in the repo, not only for changed files",
			checked = "true",
			unchecked = "false"
		)
	}

	cleanup {
		artifacts(days = 14)
	}

	artifactRules = """
		checkstyle_results => checkstyle_results
	""".trimIndent()

	vcs {
		root(Settings.WpCalypso)
		cleanCheckout = true
	}

	steps {
		bashNodeScript {
			name = "Prepare environment"
			scriptContent = """
				export NODE_ENV="test"

				# Linters read workspace packages from source, so skip building them.
				export SKIP_CALYPSO_POSTINSTALL=true

				# Install modules
				${_self.yarn_install_cmd}
			"""
		}
		bashNodeScript {
			name = "Run eslint"
			scriptContent = """
				set -x

				export NODE_ENV="test"

				# Find lintable files touched in this branch, except those deleted
				function _find_files_to_lint() {
					git diff --name-only --diff-filter=d refs/remotes/origin/trunk...HEAD \
						| grep -E '(\.[cm]?[jt]sx?|\.json|\.md)${'$'}' \
						|| true
				}

				# Create temporary output directory. Export the variable so that it is
				# available in the batch runs.
				export RESULTS_DIR=checkstyle_results/eslint
				mkdir -p "${'$'}RESULTS_DIR"

				if [ "%run_full_eslint%" = true ]; then
					echo "Linting all files"
					yarn run eslint --format checkstyle --output-file "${'$'}RESULTS_DIR/results.xml" .
				else
					echo "Linting affected files"

					# When linting a large set of files we have to guard against two errors:
					#
					# - ENAMETOOLONG: we cannot pass ESLint too many files as arguments, lest we exceed
					# the maximum command line length.
					# - OOM (Out Of Memory): we cannot spawn too many processes in parallel.
					#
					# Thus, we'll process the files in batches.
					#
					# In an ideal scenario, we'd simply pipe the list of target files to `xargs`:
					#
					# _find_files | xargs -n3 -P5 yarn run eslint...
					#
					# where -n3 is the batch size and -P5 the number of parallel runs. However, we
					# want to know which batch we are currently in -- a concept that I don't think
					# xargs has -- so that each ESLint run can write to a separate file.
					#
					# So we resort to a little bit of AWK magic to reshape our list of files into
					# rows of BATCH_SIZE. Then, we use `nl` to prepend each row with an index.
					#
					# The output of the `awk | nl` chain now looks like:
					#
					#     1 file1 file2 file3
					#     2 file4 file5 file6
					#     3 file7
					#
					# - `xargs` must now use the `-L1` option to process one line at a time
					# - instead of calling `yarn` directly, we use `bash` to split the arguments
					#
					# CAVEAT: ASSUMES NO SPACES IN FILENAMES.

					BATCH_SIZE=15 # Number of files handled by each ESLint process
					MAX_PARALLEL_BATCHES=15 # Number of concurrent ESLint processes

					_find_files_to_lint \
						| awk -v"n=${'$'}BATCH_SIZE" '{printf "%%s%%s", $0, (NR%%n?"\t":"\n")}' \
						| nl \
						| xargs -L1 -P"${'$'}MAX_PARALLEL_BATCHES" bash -c '
								if [ "${'$'}#" -eq 0 ]; then
									echo "No affected files to lint"
									printf "%%s\n" \
										'\''<?xml version="1.0" encoding="utf-8"?>'\'' \
										'\''<checkstyle version="4.3"></checkstyle>'\'' \
										> "${'$'}RESULTS_DIR/results.xml"
									exit 0
								fi

								BATCH_NUM="${'$'}1"; shift
								BATCH_FILES="${'$'}@"
								yarn run eslint \
									--format checkstyle \
									--output-file "${'$'}RESULTS_DIR/batch_${'$'}{BATCH_NUM}.xml" \
									${'$'}BATCH_FILES

								# xargs will return 123 if any run returns a non-zero value. Ensure we
								# only catch relevant issues. ESLint exit codes seem to be:
								# - 0 for no errors
								# - 1 for linting errors (should ignore)
								# - 2 for other errors (should propagate)
								status=${'$'}?
								if [ ${'$'}status -gt 1 ]; then
									exit ${'$'}status
								fi
						' yarn-batch # Arbitrary name to be used as each batch's progname
				fi
			"""
		}
		bashNodeScript {
			name = "Run code quality linters"
			scriptContent = """
				yarn run lint:unused-state-action-types
				yarn run lint:config-defaults
			"""
		}
		bashNodeScript {
			name = "Run stylelint"
			scriptContent = """
				# In the future, we may add the stylelint cache here.
				yarn run lint:css
				yarn run lint:mixedindent
			"""
		}
	}

	triggers {
		vcs {
			branchFilter = """
				+:*
				-:trunk
				-:pull*
			""".trimIndent()
		}
	}

	failureConditions {
		executionTimeoutMin = 20
		failOnMetricChange {
			metric = BuildFailureOnMetric.MetricType.INSPECTION_ERROR_COUNT
			threshold = 0
			units = BuildFailureOnMetric.MetricUnit.DEFAULT_UNIT
			comparison = BuildFailureOnMetric.MetricComparison.MORE
			compareTo = value()
		}
	}

	features {
		feature {
			type = "xml-report-plugin"
			param("xmlReportParsing.reportType", "checkstyle")
			param("xmlReportParsing.reportDirs", "checkstyle_results/**/*.xml")
			param("xmlReportParsing.verboseOutput", "true")
		}
		perfmon {
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}
		commitStatusPublisher {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			publisher = github {
				githubUrl = "https://api.github.com"
				authType = personalToken {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
			}
		}
	}
})

object Translate : BuildType({
	id("calypso_WebApp_Translate")
	name = "Translate"
	description = "Extract translatable strings from the source code and build POT file"

	vcs {
		root(Settings.WpCalypso)
		branchFilter = allBranchesExceptMergeQueue()
		cleanCheckout = true
	}

	steps {
		bashNodeScript {
			name = "Prepare environment"
			scriptContent = """
				# String extraction only reads source files, so skip building workspace packages
				# and downloading the Playwright browsers this image would otherwise fetch.
				export SKIP_CALYPSO_POSTINSTALL=true
				export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

				# Install modules
				${_self.yarn_install_cmd}
			"""
			dockerImage = "%docker_image_e2e%"
		}
		bashNodeScript {
			name = "Extract strings"
			scriptContent = """
				# Run script to extract strings from source code
				yarn run translate

				# Move `calypso-strings.pot` to artifacts directory
				mkdir -p ./translate
				mv public/calypso-strings.pot ./translate/

				# Publish calypso-string.pot artifact
				echo "##teamcity[publishArtifacts './translate/calypso-strings.pot']"
			"""
			dockerImage = "%docker_image_e2e%"
		}
		bashNodeScript {
			name = "Build New Strings .pot"
			scriptContent = """
				# Export LocalCI Client Authentication Variables
				export LOCALCI_APP_SECRET="%TRANSLATE_GH_APP_SECRET%"
				export LOCALCI_APP_ID="%TRANSLATE_GH_APP_ID%"

				# Clone GP LocalCI Client
				git clone --single-branch --depth=1 https://github.com/Automattic/gp-localci-client.git

				# Build `localci-new-strings.pot`
				DEFAULT_BRANCH=trunk bash gp-localci-client/generate-new-strings-pot.sh "%teamcity.build.branch%" "${Settings.WpCalypso.paramRefs.buildVcsNumber}" "./translate"

				# Remove GP LocalCI Client
				rm -rf gp-localci-client

				# Publish localci-new-strings.pot artifact
				echo "##teamcity[publishArtifacts './translate/localci-new-strings.pot']"
			"""
			dockerImage = "%docker_image_e2e%"
		}
		bashNodeScript {
			name = "Notify GlotPress Translate build is ready"
			scriptContent = """
				if [[ "%teamcity.build.branch.is_default%" == "true" ]]; then
					exit 0
				fi

				curl -X POST https://translate.wordpress.com/api/localci/-relay-new-strings-to-gh \
					-H 'Cache-Control: no-cache' \
					-H 'Content-Type: application/json' \
					-d '{
							"payload": {
								"username": "Automattic",
								"reponame": "wp-calypso",
								"branch": "%teamcity.build.branch%",
								"vcs_revision": "${Settings.WpCalypso.paramRefs.buildVcsNumber}",
								"build_num": "%teamcity.build.id%"
							}
						}'
			"""
		}
	}

	triggers {
		vcs {
			branchFilter = """
				+:*
				-:pull*
			""".excludeMergeQueueBranches()
		}
	}

	features {
		perfmon {
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}
		commitStatusPublisher {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			publisher = github {
				githubUrl = "https://api.github.com"
				authType = personalToken {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
			}
		}
	}
})

object PlaywrightTestPRMatrix : BuildType({
	templates(CalypsoE2ETestsBuildTemplate)
	id("calypso_WebApp_Calypso_E2E_Playwright_Test_Matrix")
	uuid = "074d8ae0-0859-4b4d-bf66-709f24ae5406"
	name = "E2E Tests (Playwright Test)"
	description = "Runs Calypso e2e tests on pull requests using Playwright Test runner with build matrix"

	params {
		param("TEST_GROUP", "@calypso-pr")
        param("DOCKER_IMAGE_BUILD_NUMBER", "${BuildDockerImage.depParamRefs.buildNumber}")
		param("IGNORE_TEST_GROUP_FOR_E2E_CHANGES", "true")
	}

	features {
		matrix {
			param("PROJECT", listOf(
				value("desktop", label = "Desktop"),
				value("mobile", label = "Mobile"),
			))
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}
	}

	triggers {
		vcs {
			branchFilter = """
				+:*
				-:pull*
				-:trunk
			""".excludeMergeQueueBranches()
			triggerRules = """
				-:**.md
			""".trimIndent()
		}
	}

	dependencies {
		snapshot(BuildDockerImage) {
			onDependencyFailure = FailureAction.FAIL_TO_START
		}
	}

})

object PreReleaseE2ETests : BuildType({
	templates(CalypsoE2ETestsBuildTemplate)
	id("calypso_WebApp_Calypso_E2E_Pre_Release")
	uuid = "9c2f634f-6582-4245-bb77-fb97d9f16533"
	name = "Pre-Release E2E Tests"
	description = "Runs pre-release suites of E2E tests against trunk on staging, intended to be run after PR merge, but before deployment to production."

	params {
		text("TEST_GROUP", "@calypso-release")
		param("CALYPSO_BASE_URL", "https://wpcalypso.wordpress.com")
		param("DASHBOARD_BASE_URL", "https://my.wordpress.com")
	}

	features {
		matrix {
			param("PROJECT", listOf(
				value("desktop", label = "Desktop"),
				value("mobile", label = "Mobile"),
			))
		}
		notifications {
			notifierSettings = slackNotifier {
				connection = "PROJECT_EXT_11"
				sendTo = "#e2eflowtesting-notif"
				messageFormat = verboseMessageFormat {
					addStatusText = true
				}
			}
			branchFilter = "+:<default>"
			buildFailedToStart = true
			// Glorybot posts failures here, but only for the run that gates the currently staged commit.
			buildFailed = false
			buildFinishedSuccessfully = false
			buildProbablyHanging = true
		}
	}
})

object PlaywrightTestDashboardPRMatrix : BuildType({
	templates(CalypsoE2ETestsBuildTemplate)
	id("calypso_WebApp_Dashboard_E2E_Playwright_Test_Matrix")
	uuid = "7106156e-0ece-4e54-9716-a45516f0fd7e"
	name = "Dashboard E2E Tests (PR)"
	description = "Runs Dashboard e2e tests on pull requests using Playwright Test runner with build matrix"

	params {
		param("TEST_GROUP", "@dashboard-pr")
		param("DOCKER_IMAGE_BUILD_NUMBER", "${BuildDockerImage.depParamRefs.buildNumber}")
	}

	features {
		matrix {
			param("PROJECT", listOf(
				value("desktop", label = "Desktop"),
				value("mobile", label = "Mobile"),
			))
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}
	}

	triggers {
		vcs {
			branchFilter = """
				+:*
				-:pull*
				-:trunk
			""".excludeMergeQueueBranches()
			triggerRules = """
				-:**.md
				+:client/dashboard/**
				+:packages/**
				+:test/e2e/specs/dashboard/**
				+:.yarnrc.yml
			""".trimIndent()
		}
	}

	dependencies {
		snapshot(BuildDockerImage) {
			onDependencyFailure = FailureAction.FAIL_TO_START
		}
	}
})


object PlaywrightTestA4APRMatrix : BuildType({
	templates(CalypsoE2ETestsBuildTemplate)
	id("calypso_WebApp_A4A_E2E_Playwright_Test_Matrix")
	uuid = "1ac8958e-d3e6-4fd1-a0f5-d1b2614900e3"
	name = "A4A E2E Tests (PR)"
	description = "Runs Automattic for Agencies e2e tests on pull requests using Playwright Test runner with build matrix"

	params {
		param("TEST_GROUP", "@a8c-for-agencies")
		param("DOCKER_IMAGE_BUILD_NUMBER", "${BuildDockerImage.depParamRefs.buildNumber}")
	}

	features {
		matrix {
			param("PROJECT", listOf(
				value("desktop", label = "Desktop"),
				value("mobile", label = "Mobile"),
			))
		}
		pullRequests {
			vcsRootExtId = "${Settings.WpCalypso.id}"
			provider = github {
				authType = token {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
				filterAuthorRole = PullRequests.GitHubRoleFilter.EVERYBODY
			}
		}
	}

	triggers {
		vcs {
			branchFilter = """
				+:*
				-:pull*
				-:trunk
			""".excludeMergeQueueBranches()
			triggerRules = """
				-:**.md
				+:client/a8c-for-agencies/**
				+:test/e2e/specs/a8c-for-agencies/**
			""".trimIndent()
		}
	}

	dependencies {
		snapshot(BuildDockerImage) {
			onDependencyFailure = FailureAction.FAIL_TO_START
		}
	}
})

object AuthenticationE2ETests : BuildType({
	templates(CalypsoE2ETestsBuildTemplate)
	id("calypso_WebApp_Calypso_E2E_Authentication")
	uuid = "f5036e29-f400-49ea-b5c5-4aba9307c5e8"
	name = "Authentication E2E Tests"
	description = "Runs the authentication group E2E tests"

	params {
		param("PROJECT", "authentication")
		param("CALYPSO_BASE_URL", "https://wordpress.com")
		param("DASHBOARD_BASE_URL", "https://my.wordpress.com")
	}

	features {
		notifications {
			notifierSettings = slackNotifier {
				connection = "PROJECT_EXT_11"
				sendTo = "#e2eflowtesting-notif"
				messageFormat = verboseMessageFormat {
					addStatusText = true
				}
			}
			branchFilter = "+:<default>"
			buildFailedToStart = true
			buildFailed = true
			buildFinishedSuccessfully = false
			buildProbablyHanging = true
		}
	}

	triggers {
		schedule {
			schedulingPolicy = cron {
				hours = "*/6"
			}
			branchFilter = "+:<default>"
			triggerBuild = always()
			withPendingChangesOnly = true
		}
	}
})

object LoggedOutSignupContentBlockerE2ETests : BuildType({
	templates(CalypsoE2ETestsBuildTemplate)
	id("calypso_WebApp_Calypso_E2E_Logged_Out_Signup_Content_Blocker")
	uuid = "a845946a-7e81-44ed-88f5-1aae87662d25"
	name = "Logged-out signup content-blocker E2E Tests"
	description = "Opens the logged-out wordpress.com homepage in a browser that runs common content-blocker lists and checks that Get started still reaches a usable signup step (DOTOBRD-569)."
	// Failures come from production or the filter lists, not the trunk commit a scheduled run is pinned to.
	disableSettings("calypso_e2e_commit_status_publisher")

	params {
		param("TEST_GROUP", "@content-blocker")
		param("CALYPSO_BASE_URL", "https://wordpress.com")
		param("DASHBOARD_BASE_URL", "https://my.wordpress.com")
	}

	steps {
		bashNodeScript {
			name = "Add the run summary to the build status"
			id = "add_run_summary"
			// The spec writes which Calypso commit production served and which filter list
			// versions it used, so a failure shows what changed since the last pass.
			executionMode = BuildStep.ExecutionMode.ALWAYS
			scriptContent = """
				SUMMARY_FILE=test/e2e/output/content-blocker-run-summary.txt
				[[ -f "${'$'}SUMMARY_FILE" ]] || exit 0
				echo "Filter lists:"
				tail -n +2 "${'$'}SUMMARY_FILE"
				# Escape the characters TeamCity service messages reserve.
				COMMIT=${'$'}(head -n 1 "${'$'}SUMMARY_FILE" | sed -e "s/|/||/g" -e "s/'/|'/g" -e "s/\[/|[/g" -e "s/\]/|]/g")
				echo "##teamcity[buildStatus text='{build.status.text} · ${'$'}COMMIT']"
			"""
		}
	}

	features {
		matrix {
			param("PROJECT", listOf(
				value("desktop", label = "Desktop"),
				value("mobile", label = "Mobile"),
			))
		}
		notifications {
			notifierSettings = slackNotifier {
				connection = "PROJECT_EXT_11"
				sendTo = "#dotcom-quake"
				messageFormat = verboseMessageFormat {
					addStatusText = true
				}
			}
			branchFilter = "+:<default>"
			buildFailedToStart = true
			buildFailed = true
			buildFinishedSuccessfully = false
			buildProbablyHanging = true
		}
	}

	triggers {
		schedule {
			schedulingPolicy = cron {
				hours = "*/6"
			}
			branchFilter = "+:<default>"
			triggerBuild = always()
			// The check targets what production serves, which changes without a trunk commit.
			withPendingChangesOnly = false
		}
	}
})
