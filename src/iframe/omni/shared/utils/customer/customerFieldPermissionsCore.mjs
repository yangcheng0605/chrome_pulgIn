/**
 * Field definitions returned by /field_config/list include permissions already
 * resolved by the backend for the current user. Keep a permissive fallback for
 * older API responses during rollout, while accepting boolean-like API values.
 */
const isEffectivePermissionAllowed = (field, permission) => {
  const value = field?.effective_permissions?.[permission];

  if (value === undefined || value === null) return true;

  return value === true || value === 1 || value === "1" || value === "true";
};

export const isCustomerFieldMarkedRequired = (required) =>
  required === true || required === 1 || required === "1" || required === "true";

export const canViewCustomerField = (field) =>
  isEffectivePermissionAllowed(field, "visible");

export const canWriteCustomerField = (field) =>
  isEffectivePermissionAllowed(field, "writable");

export const canReadCustomerField = (field) =>
  isEffectivePermissionAllowed(field, "readable");

export const isCustomerFieldRequired = (field) =>
  isCustomerFieldMarkedRequired(field?.required) &&
  canReadCustomerField(field) &&
  canWriteCustomerField(field);

export const buildCustomerFieldPermissionMap = (fields = []) =>
  fields.reduce((map, field) => {
    map[field.name] = {
      displayName: field.display_name,
      visible: canViewCustomerField(field),
      readable: canReadCustomerField(field),
      writable: canWriteCustomerField(field),
      required: isCustomerFieldMarkedRequired(field.required),
    };
    return map;
  }, {});

export const canViewCustomerFieldByName = (permissionMap, fieldName) =>
  permissionMap?.[fieldName]?.visible !== false;

export const canWriteCustomerFieldByName = (permissionMap, fieldName) =>
  permissionMap?.[fieldName]?.writable !== false;

export const canReadCustomerFieldByName = (permissionMap, fieldName) =>
  permissionMap?.[fieldName]?.readable !== false;

export const isCustomerFieldRequiredByName = (permissionMap, fieldName) => {
  const field = permissionMap?.[fieldName];
  return (
    Boolean(field?.required) &&
    field?.readable !== false &&
    field?.writable !== false
  );
};

export const isUnreadableCustomerFieldValue = (value) =>
  typeof value === "string" && /^\*+$/.test(value);

export const omitUnreadableCustomerPayloadFields = (
  payload,
  permissionMap,
  payloadFieldNameMap = {}
) =>
  Object.keys(permissionMap || {}).reduce((result, fieldName) => {
    if (!canReadCustomerFieldByName(permissionMap, fieldName)) {
      delete result[payloadFieldNameMap[fieldName] || fieldName];
    }
    return result;
  }, { ...payload });
