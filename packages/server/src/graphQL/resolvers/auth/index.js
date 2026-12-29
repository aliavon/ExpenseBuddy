const register = require("./register");
const login = require("./login");
const logout = require("./logout");
const refreshToken = require("./refreshToken");
const verifyEmail = require("./verifyEmail");
const sendVerificationEmail = require("./sendVerificationEmail");
const requestPasswordReset = require("./requestPasswordReset");
const resetPassword = require("./resetPassword");
const changePassword = require("./changePassword");
const requestEmailChange = require("./requestEmailChange");
const confirmEmailChange = require("./confirmEmailChange");
const createFamily = require("./createFamily");
const updateFamily = require("./updateFamily");
const joinFamilyByCode = require("./joinFamilyByCode");
const acceptFamilyInvitation = require("./acceptFamilyInvitation");
const leaveFamilyIfNotOwner = require("./leaveFamily"); // Use schema name
const inviteToFamily = require("./inviteToFamily");
const requestJoinFamily = require("./requestJoinFamily");
const respondToJoinRequest = require("./respondToJoinRequest");
const removeFamilyMember = require("./removeFamilyMember");
const requestTelegramLink = require("./requestTelegramLink");
const cancelTelegramLink = require("./cancelTelegramLink");
const unlinkTelegram = require("./unlinkTelegram");

module.exports = {
  register,
  login,
  logout,
  refreshToken,
  verifyEmail,
  sendVerificationEmail,
  requestPasswordReset,
  resetPassword,
  changePassword,
  requestEmailChange,
  confirmEmailChange,
  createFamily,
  updateFamily,
  joinFamilyByCode,
  acceptFamilyInvitation,
  leaveFamilyIfNotOwner, // Schema uses this name
  inviteToFamily,
  requestJoinFamily,
  respondToJoinRequest,
  removeFamilyMember,
  requestTelegramLink,
  cancelTelegramLink,
  unlinkTelegram,
};
