const assert = require("node:assert/strict");
const layoutTools = require("../shared/profile-layout.js");
const standardSchema = require("../shared/field-schema.js");

const layout = layoutTools.normalize({
  hiddenStandardFields: ["pronouns", "pronouns", ""],
  sections: [
    {
      id: "family",
      name: "Family members",
      fields: [
        { id: "family_notes", label: "Family notes", type: "textarea" }
      ],
      groups: [
        {
          id: "member_1",
          name: "Family member 1",
          fields: [
            { id: "member_1_name", label: "Name", type: "text" },
            { id: "member_1_age", label: "Age", type: "number" }
          ]
        }
      ]
    }
  ]
});

assert.deepEqual(layout.hiddenStandardFields, ["pronouns"]);
const customFields = layoutTools.flattenCustomFields(layout);
assert.equal(customFields.length, 3);
assert.equal(customFields[1].key, "custom_member_1_name");
assert.equal(customFields[1].section, "Family members");
assert.equal(customFields[1].subgroup, "Family member 1");
assert.ok(customFields[1].aliases.includes("Family members Family member 1 Name"));
assert.equal(customFields[2].type, "number");

const active = layoutTools.activeSchema(standardSchema, layout);
assert.equal(active.some((field) => field.key === "pronouns"), false);
assert.equal(active.some((field) => field.key === "custom_member_1_name"), true);

layout.sections[0].groups[0].fields[0].label = "Member full name";
const renamed = layoutTools.flattenCustomFields(layout);
assert.equal(renamed[1].key, "custom_member_1_name");
assert.equal(renamed[1].label, "Member full name");
assert.equal(layoutTools.collectCustomKeys(layout).length, 3);
console.log("All mutable profile-layout tests passed.");
