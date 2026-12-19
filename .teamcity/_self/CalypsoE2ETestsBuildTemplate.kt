package _self

import _self.lib.utils.cancelSupersededBuilds
import _self.lib.utils.mergeTrunk
import _self.lib.utils.allBranchesExceptMergeQueue
import _self.lib.utils.throttleActionParams

import jetbrains.buildServer.configs.kotlin.v2019_2.*
import jetbrains.buildServer.configs.kotlin.v2019_2.buildFeatures.*
import jetbrains.buildServer.configs.kotlin.v2019_2.buildSteps.*
import jetbrains.buildServer.configs.kotlin.v2019_2.failureConditions.BuildFailureOnMetric
import jetbrains.buildServer.configs.kotlin.v2019_2.failureConditions.failOnMetricChange

object CalypsoE2ETestsBuildTemplate : Template({
	name = "Calypso E2E Tests Build Template"
	description = "Runs Calypso Playwright e2e tests using Playwright Test runner"

	vcs {
		root(Settings.WpCalypso)
		branchFilter = allBranchesExceptMergeQueue()
		cleanCheckout = true
	}

  	params {
		param("env.NODE_CONFIG_ENV", "test")
		param("env.PLAYWRIGHT_BROWSERS_PATH", "0")
		param("env.LOCALE", "en")
		throttleActionParams()
		// required in the CTRF report
		param("env.BRANCH_NAME", "%teamcity.build.branch%")
		param("PROJECT", "desktop")
		text("TEST_GROUP", "")
		text("CALYPSO_BASE_URL", "")
		text("DASHBOARD_BASE_URL", "")
		text("DASHBOARD_A4A_BASE_URL", "")
		text("DOCKER_IMAGE_BUILD_NUMBER", "")
		text("EXTRA_ENV_VARS", "")
		param("IGNORE_TEST_GROUP_FOR_E2E_CHANGES", "false")
	}

  	features {
		perfmon {}
		
		xmlReport {
      		reportType = XmlReport.XmlReportType.JUNIT
      		rules = "+:test/e2e/output/results.xml"
			verbose = true
    	}

		commitStatusPublisher {
			id = "calypso_e2e_commit_status_publisher"
			vcsRootExtId = "${Settings.WpCalypso.id}"
			publisher = github {
				githubUrl = "https://api.github.com"
				authType = personalToken {
					token = "credentialsJSON:57e22787-e451-48ed-9fea-b9bf30775b36"
				}
			}
		}
	}

  	steps {
		cancelSupersededBuilds()

		mergeTrunk( skipIfConflict = true )

    	bashNodeScript {
			name = "Prepare environment"
      		id = "prepare_e2e_environment"
			scriptContent = """
				# Install deps
				yarn workspaces focus wp-e2e-tests @automattic/calypso-e2e

				# Decrypt secrets
				E2E_SECRETS_KEY="%E2E_SECRETS_ENCRYPTION_KEY_CURRENT%" yarn workspace @automattic/calypso-e2e decrypt-secrets

				# Build packages
				yarn workspace @automattic/calypso-e2e build
			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Determine Calypso URL"
			id = "determine_calypso_url"
			scriptContent = """
				echo "Determining Calypso URL"
				FINAL_URL=""

				# Check if both DOCKER_IMAGE_BUILD_NUMBER and CALYPSO_BASE_URL are set
				if [[ -n "%DOCKER_IMAGE_BUILD_NUMBER%" && -n "%CALYPSO_BASE_URL%" ]]; then
					echo "ERROR: Both DOCKER_IMAGE_BUILD_NUMBER and CALYPSO_BASE_URL are set. Please set only one of them."
					exit 1
				fi

				# If DOCKER_IMAGE_BUILD_NUMBER is set, use it to get the Calypso URL
				if [[ -n "%DOCKER_IMAGE_BUILD_NUMBER%" ]]; then
					echo "Getting Calypso url for build %DOCKER_IMAGE_BUILD_NUMBER%"
					chmod +x ./bin/get-calypso-live-url.sh
					FINAL_URL=${'$'}(./bin/get-calypso-live-url.sh %DOCKER_IMAGE_BUILD_NUMBER%)
					if [[ ${'$'}? -ne 0 ]]; then
						# Command failed. script result contains stderr
						echo ${'$'}FINAL_URL
						exit 1
					fi
				elif [[ -n "%CALYPSO_BASE_URL%" ]]; then
					# CALYPSO_BASE_URL is already set, use it directly
					echo "Using provided CALYPSO_BASE_URL: %CALYPSO_BASE_URL%"
					FINAL_URL="%CALYPSO_BASE_URL%"
				else
					echo "ERROR: Neither DOCKER_IMAGE_BUILD_NUMBER nor CALYPSO_BASE_URL is set. Please set one of them."
					exit 1
				fi

				# Set the CALYPSO_BASE_URL parameter for other steps to use
				echo "CALYPSO_BASE_URL: ${'$'}FINAL_URL"
				echo "##teamcity[setParameter name='CALYPSO_BASE_URL' value='${'$'}FINAL_URL']"
			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Determine Dashboard URL"
			id = "determine_dashboard_url"
			scriptContent = """
				# Only run if DASHBOARD_BASE_URL needs to be determined
				if [[ -z "%DASHBOARD_BASE_URL%" && -z "%DOCKER_IMAGE_BUILD_NUMBER%" ]]; then
					echo "DASHBOARD_BASE_URL not needed, skipping"
					exit 0
				fi

				echo "Determining Dashboard URL"
				FINAL_URL=""

				# Check if both DOCKER_IMAGE_BUILD_NUMBER and DASHBOARD_BASE_URL are set
				if [[ -n "%DOCKER_IMAGE_BUILD_NUMBER%" && -n "%DASHBOARD_BASE_URL%" ]]; then
					echo "ERROR: Both DOCKER_IMAGE_BUILD_NUMBER and DASHBOARD_BASE_URL are set. Please set only one of them."
					exit 1
				fi

				# If DOCKER_IMAGE_BUILD_NUMBER is set, use it to get the Dashboard URL
				if [[ -n "%DOCKER_IMAGE_BUILD_NUMBER%" ]]; then
					echo "Getting Dashboard url for build %DOCKER_IMAGE_BUILD_NUMBER%"
					chmod +x ./bin/get-calypso-live-url.sh
					FINAL_URL=${'$'}(./bin/get-calypso-live-url.sh %DOCKER_IMAGE_BUILD_NUMBER% dashboard)
					if [[ ${'$'}? -ne 0 ]]; then
						# Command failed. script result contains stderr
						echo ${'$'}FINAL_URL
						exit 1
					fi
				elif [[ -n "%DASHBOARD_BASE_URL%" ]]; then
					# DASHBOARD_BASE_URL is already set, use it directly
					echo "Using provided DASHBOARD_BASE_URL: %DASHBOARD_BASE_URL%"
					FINAL_URL="%DASHBOARD_BASE_URL%"
				fi

				# Set the DASHBOARD_BASE_URL parameter for other steps to use
				echo "DASHBOARD_BASE_URL: ${'$'}FINAL_URL"
				echo "##teamcity[setParameter name='DASHBOARD_BASE_URL' value='${'$'}FINAL_URL']"
			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Determine A4A Dashboard URL"
			id = "determine_a4a_dashboard_url"
			scriptContent = """
				if [[ -n "%DASHBOARD_A4A_BASE_URL%" || -z "%DOCKER_IMAGE_BUILD_NUMBER%" ]]; then
					echo "No A4A Dashboard preview needed, skipping"
					exit 0
				fi

				# Starting a preview takes a while, so skip it for the groups without A4A specs.
				if [[ "%TEST_GROUP%" != "@a8c-for-agencies" && "%IGNORE_TEST_GROUP_FOR_E2E_CHANGES%" != "true" ]]; then
					echo "This build doesn't run A4A specs, skipping"
					exit 0
				fi

				echo "Getting A4A Dashboard url for build %DOCKER_IMAGE_BUILD_NUMBER%"
				chmod +x ./bin/get-calypso-live-url.sh
				# Only the A4A Dashboard spec needs this URL, so a failure here must not stop the others.
				if ! FINAL_URL=${'$'}(./bin/get-calypso-live-url.sh %DOCKER_IMAGE_BUILD_NUMBER% dashboard-a4a); then
					echo "##teamcity[message text='Could not get the A4A Dashboard URL, so its spec will fail if it runs.' status='WARNING']"
					exit 0
				fi

				echo "DASHBOARD_A4A_BASE_URL: ${'$'}FINAL_URL"
				echo "##teamcity[setParameter name='DASHBOARD_A4A_BASE_URL' value='${'$'}FINAL_URL']"
			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Set extra environment variables"
			id = "set_extra_env_vars"
			scriptContent = """
				# Parse EXTRA_ENV_VARS param (KEY=value pairs) and set as TeamCity env params.
				# Pairs are separated by semicolons. A value with no semicolon keeps the
				# older comma-separated form, so a saved custom run still parses.
				if [[ -n "%EXTRA_ENV_VARS%" ]]; then
					SEPARATOR=','
					[[ "%EXTRA_ENV_VARS%" == *";"* ]] && SEPARATOR=';'
					IFS="${'$'}SEPARATOR" read -ra ENV_PAIRS <<< "%EXTRA_ENV_VARS%"
					for pair in "${'$'}{ENV_PAIRS[@]}"; do
						KEY="${'$'}{pair%%=*}"
						VALUE="${'$'}{pair#*=}"
						echo "##teamcity[setParameter name='env.${'$'}KEY' value='${'$'}VALUE']"
					done
				fi
			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Run e2e tests"
			id = "run_tests"
			scriptContent = """

				# Resolve the Playwright grep flag. When IGNORE_TEST_GROUP_FOR_E2E_CHANGES is
				# "true", adapt TEST_GROUP to the changed E2E files (union with changed specs,
				# or run all but @p2 and @content-blocker on a non-spec change; see
				# bin/e2e-grep-flag.sh for the P2 cases); otherwise use TEST_GROUP as is. With no
				# TEST_GROUP, run all tests but @content-blocker, which has its own scheduled build.
				if [[ "%IGNORE_TEST_GROUP_FOR_E2E_CHANGES%" == "true" ]]; then
					# The script always prints a flag, so a failure must not fall through to
					# running every test.
					GREP_FLAG=${'$'}(TEST_GROUP="%TEST_GROUP%" ./bin/e2e-grep-flag.sh) || {
						echo "bin/e2e-grep-flag.sh failed; not running tests." >&2
						exit 1
					}
				elif [[ -n "%TEST_GROUP%" ]]; then
					GREP_FLAG="--grep=%TEST_GROUP%"
				else
					GREP_FLAG="--grep-invert=@content-blocker(\s|${'$'})"
				fi
				echo "Playwright grep flag: ${'$'}GREP_FLAG"

				cd test/e2e
				# Clear any stale teardown-leak markers from a reused checkout before this run.
				# Recursive over output/: markers should land in output/teardown-leaks, but a
				# path drift must not leave a stale marker that fails a later run.
				find output -name 'account-*.json' -delete 2>/dev/null || true
				echo "CALYPSO_BASE_URL=%CALYPSO_BASE_URL%"
				export CALYPSO_BASE_URL="%CALYPSO_BASE_URL%"
				echo "DASHBOARD_BASE_URL=%DASHBOARD_BASE_URL%"
				export DASHBOARD_BASE_URL="%DASHBOARD_BASE_URL%"
				echo "DASHBOARD_A4A_BASE_URL=%DASHBOARD_A4A_BASE_URL%"
				export DASHBOARD_A4A_BASE_URL="%DASHBOARD_A4A_BASE_URL%"
				echo "Running Playwright tests for project: %PROJECT%"
				yarn test:pw:%PROJECT% "${'$'}GREP_FLAG"
				"""
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Check for E2E teardown leaks"
			id = "check_teardown_leaks"
			// Runs even when tests passed or failed: a leaked test user can occur on a green run.
			executionMode = BuildStep.ExecutionMode.ALWAYS
			scriptContent = """
				# Recursive over output/ rather than only output/teardown-leaks: if the
				# marker path ever drifts from the spec-side LEAK_DIR, a hardcoded subdir
				# check would find nothing and pass a leaking run green. Markers are named
				# account-*.json wherever they land.
				MARKERS=${'$'}( find test/e2e/output -name 'account-*.json' 2>/dev/null || true )
				# The end-of-run reaper clears a record once its account is closed or
				# written out as a marker above. A record still here means that never
				# happened - the reaper did not run (aborted run, crashed worker), timed
				# out, or could not record the leak - so the account is still open.
				# Count only: these records hold bearer tokens and must not be echoed
				# into the build log.
				PENDING=${'$'}( find test/e2e/.teardown-pending -name 'pending-*.json' 2>/dev/null || true )
				if [ -n "${'$'}PENDING" ]; then
					PENDING_COUNT=${'$'}( printf '%s\n' "${'$'}PENDING" | wc -l | tr -d ' ' )
					echo "E2E TEARDOWN LEAK - ${'$'}PENDING_COUNT deferred account close(s) were not completed."
					echo "##teamcity[buildProblem description='E2E teardown leak: ${'$'}PENDING_COUNT deferred close(s) not completed' identity='e2e_teardown_pending']"
				fi
				# Atomic-only leaks warn (the wpcom sweeper closes them once the site is gone); a failed plan cancellation or any other marker fails the build.
				ATOMIC_MARKERS=""
				OTHER_MARKERS=""
				if [ -n "${'$'}MARKERS" ]; then
					while IFS= read -r marker; do
						if node -e 'const m = JSON.parse( require( "fs" ).readFileSync( process.argv[ 1 ], "utf8" ) ); process.exit( typeof m.error === "string" && m.error.includes( "atomic-site" ) && ! m.cancelError ? 0 : 1 );' "${'$'}marker" 2>/dev/null; then
							ATOMIC_MARKERS="${'$'}ATOMIC_MARKERS${'$'}marker"${'$'}'\n'
						else
							OTHER_MARKERS="${'$'}OTHER_MARKERS${'$'}marker"${'$'}'\n'
						fi
					done <<< "${'$'}MARKERS"
				fi
				if [ -n "${'$'}ATOMIC_MARKERS" ]; then
					ATOMIC_COUNT=${'$'}( printf '%s' "${'$'}ATOMIC_MARKERS" | wc -l | tr -d ' ' )
					echo "E2E TEARDOWN WARNING - the following test users were not closed because their Atomic site was still being removed:"
					printf '%s' "${'$'}ATOMIC_MARKERS" | while IFS= read -r marker; do cat "${'$'}marker" 2>/dev/null || true; done
					echo "##teamcity[message text='E2E teardown: ${'$'}ATOMIC_COUNT Atomic test user(s) left for the wpcom sweeper' status='WARNING']"
					echo "##teamcity[buildStatus text='{build.status.text}; ${'$'}ATOMIC_COUNT Atomic test user(s) left for the wpcom sweeper']"
				fi
				if [ -n "${'$'}OTHER_MARKERS" ]; then
					COUNT=${'$'}( printf '%s' "${'$'}OTHER_MARKERS" | wc -l | tr -d ' ' )
					echo "E2E TEARDOWN LEAK - the following test users were not closed (their blogs leak with them):"
					printf '%s' "${'$'}OTHER_MARKERS" | while IFS= read -r marker; do cat "${'$'}marker" 2>/dev/null || true; done
					# A buildProblem service message fails the build regardless of the runner exit code
					# (nonZeroExitCode = false). Do NOT add 'exit 1': this ALWAYS step must leave green runs green.
					echo "##teamcity[buildProblem description='E2E teardown leak: ${'$'}COUNT test user(s) not closed - see %PROJECT%/output' identity='e2e_teardown_leak']"
				fi
			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}

		bashNodeScript {
			name = "Upload CTRF report"
			id = "upload_ctrf_report"
			scriptContent = """
				export E2E_SECRETS_KEY="%E2E_SECRETS_ENCRYPTION_KEY_CURRENT%"

				# Find and upload CTRF report if it exists
				CTRF_REPORT=${'$'}(find test/e2e/output -name "ctrf-report-*.json" -type f | head -n 1)

				if [[ -n "${'$'}CTRF_REPORT" ]]; then
					echo "Found CTRF report: ${'$'}CTRF_REPORT"
					AWS_ACCESS_KEY_ID=%A8C_TEST_REPORTS_S3_ACCESS_KEY% \
					AWS_SECRET_ACCESS_KEY=%A8C_TEST_REPORTS_S3_SECRET_ACCESS_KEY% \
						aws s3 cp "${'$'}CTRF_REPORT" %A8C_TEST_REPORTS_S3_ROOT%/reports/ctrf/calypso/
					echo "CTRF report uploaded successfully"
				else
					echo "No CTRF report found, skipping upload"
				fi

			""".trimIndent()
			dockerImage = "%docker_image_e2e%"
		}
  }

  	artifactRules = """
		test/e2e/output => %PROJECT%/output
	""".trimIndent()
  
  	failureConditions {
		executionTimeoutMin = 30
		// Don't fail if the runner exists with a non zero code. This allows a build to pass if the failed tests have been muted previously.
		nonZeroExitCode = false

		supportTestRetry = true

		// Fail if the number of passing tests is 50% or less than the last build. This will catch the case where the test runner crashes and no tests are run.
		failOnMetricChange {
			metric = BuildFailureOnMetric.MetricType.PASSED_TEST_COUNT
			threshold = 50
			units = BuildFailureOnMetric.MetricUnit.PERCENTS
			comparison = BuildFailureOnMetric.MetricComparison.LESS
			compareTo = build {
				buildRule = lastSuccessful()
			}
		}
	}
})
