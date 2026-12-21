Feature: Checklist in its project and canvas

  @UC-CHECKLIST-6 @UC-CHECKLIST-18
  Scenario: Picked containers take priority
    Given the person made the standing checklist "Review" for issues
    And the tracker reads "gh#105" as an issue
    And the person picks "gh#105"
    When Review is assigned to Editor and only Board is picked
    Then Review is set aside and the page explains why gh#105 is hidden
    When the person shows the clicked issue instead
    Then Review and gh#105 are in front

  @UC-CHECKLIST-17
  Scenario: Focus on one part
    Given the person made the standing checklist "Review" for issues
    And the tracker reads "gh#105" as an issue
    And the tracker reads "gh#106" as an issue
    When the person picks the part naming only gh#106
    Then only the checklist for gh#106 remains

  @UC-CHECKLIST-19
  Scenario: Read progress at different sizes
    Given the person made the standing checklist "Review" for issues
    And "Review" has the lines "Checked, Broken, Pending"
    And the tracker reads "gh#105" as an issue
    When the person ticks "Checked" on "Review" for "gh#105"
    And the person marks "Broken" on "Review" as failed for "gh#105"
    And the person marks "Pending" on "Review" as working for "gh#105"
    And the person picks "gh#105"
    Then the expanding glance and footer show one passed, one failing and Pending underway

  @UC-CHECKLIST-27
  Scenario: Queue guidance
    Given the host offers Build Lane for verification
    When the agent creates the one-off checklist "Release"
    Then the agent reads "queue them in Build Lane (its lane_run tool)"

  @UC-CHECKLIST-29
  Scenario: Copy between projects
    Given another project holds the Release list
    When the person imports Release
    Then the copy and original both contain Tag

  @UC-CHECKLIST-34
  Scenario: Upgrade a single file with a tick from before states
    Given the project holds a layout one Release list with Tag ticked on gh#105
    When the person picks "gh#105"
    Then "Release" for "gh#105" reads "Tag: passed"
    When the person picks "gh#105"
    Then the page shows "Release"
    And "Release" for "gh#105" reads "Tag: passed"
