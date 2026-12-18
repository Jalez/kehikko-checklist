Feature: Managing the lists
  Renaming and removing are the person's, on the page. How much room the lists take is said to the person and to an
  agent; what to purge is the person's decision, previewed first and kept in a backup.

  @UC-CHECKLIST-28
  Scenario: The person renames and removes a list; an agent has no tool to remove one
    Given the person made the one-off checklist "Release prep"
    When the person renames "Release prep" to "Release 2.3 prep"
    And the agent reads every checklist
    Then the agent reads "Release 2.3 prep"
    When the person removes the checklist "Release 2.3 prep"
    And the agent reads every checklist
    Then the agent does not read "Release 2.3 prep"
    And the door offers no tool to remove a checklist

  @UC-CHECKLIST-30
  Scenario: Storage, for the person and the agent
    Given the person made the standing checklist "Issue standards" for issues
    And "Issue standards" has the lines "Reproduced"
    And the tracker reads "gh#105" as an issue
    And the person ticks "Reproduced" on "Issue standards" for "gh#105"
    When the person opens Storage
    Then Storage says "Issue standards" holds 1 tick
    When the agent reads the storage
    Then the agent reads "Issue standards"
    And the agent reads "1 ticks"
    And the agent reads "there is no tool for it"

  @UC-CHECKLIST-31
  Scenario: Finished items are purged after a preview, and put back from the backup
    Given the person made the one-off checklist "Release prep"
    And "Release prep" has the lines "Changelog written"
    And the person holds "Release prep" against "gh#50"
    And the person ticks "Changelog written" on "Release prep" for "gh#50"
    And the tracker reads "gh#50" as an issue closed on "2026-09-01"
    When the person previews a purge of items finished over 30 days ago
    Then the preview takes 1 target and 1 tick
    When the person confirms the purge
    Then the person is told "purged"
    And Storage lists one backup
    When the person holds "Release prep" against "gh#50"
    And the person picks "gh#50"
    Then "Release prep" for "gh#50" reads "Changelog written: unchecked"
    When the person puts the backup back
    And the person picks "gh#50"
    Then "Release prep" for "gh#50" reads "Changelog written: passed"

  @UC-CHECKLIST-31
  Scenario: A purge is refused when what it would take changed since its preview
    Given the person made the one-off checklist "Release prep"
    And "Release prep" has the lines "Changelog written"
    And the person holds "Release prep" against "gh#50"
    And the person ticks "Changelog written" on "Release prep" for "gh#50"
    And the tracker reads "gh#50" as an issue closed on "2026-09-01"
    And the tracker reads "gh#51" as an issue closed on "2026-09-01"
    When the person previews a purge of items finished over 30 days ago
    And the person ticks "Changelog written" on "Release prep" for "gh#51"
    And the person confirms the purge
    Then the person is refused with "preview"

  @UC-CHECKLIST-31
  Scenario: A purge is refused when a line was answered on a target it would take since its preview
    Given the person made the one-off checklist "Release prep"
    And "Release prep" has the lines "Changelog written, Tagged"
    And the person holds "Release prep" against "gh#50"
    And the person ticks "Changelog written" on "Release prep" for "gh#50"
    And the tracker reads "gh#50" as an issue closed on "2026-09-01"
    When the person previews a purge of items finished over 30 days ago
    Then the preview takes 1 target and 1 tick
    When the person ticks "Tagged" on "Release prep" for "gh#50"
    And the person confirms the purge
    Then the person is refused with "preview"
    When the person picks "gh#50"
    Then "Release prep" for "gh#50" reads "Changelog written: passed, Tagged: passed"
