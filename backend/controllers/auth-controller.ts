import User from '../models/user.js';
import jwt from 'jsonwebtoken';
import { HTTP_STATUS, RESPONSE_MESSAGES } from '../utils/constants.js';
import { cookieOptions } from '../utils/cookie_options.js';
import { JWT_SECRET } from '../config/utils.js';
import { ApiError } from '../utils/api-error.js';
import { ApiResponse } from '../utils/api-response.js';
import { asyncHandler } from '../utils/async-handler.js';
import { NextFunction, Request, Response } from 'express';

//REGULAR EMAIL PASSWORD STRATEGY
//1.Sign Up

export const signUpWithEmail = asyncHandler(async (req: Request, res: Response) => {
  const { userName, fullName, email, password } = req.body;
  if (!userName || !fullName || !email || !password) {
    throw new ApiError({
      status: HTTP_STATUS.BAD_REQUEST,
      message: RESPONSE_MESSAGES.COMMON.REQUIRED_FIELDS,
    });
  }

  const normalizedUserName = userName.trim().toLowerCase();
  const existingByUsername = await User.findByUsername(normalizedUserName);
  if (existingByUsername) {
    throw new ApiError({
      status: HTTP_STATUS.BAD_REQUEST,
      message: RESPONSE_MESSAGES.USERS.USER_USERNAME_EXISTS,
    });
  }

  const existingByEmail = await User.findByEmail(email);
  if (existingByEmail) {
    throw new ApiError({
      status: HTTP_STATUS.BAD_REQUEST,
      message: RESPONSE_MESSAGES.USERS.USER_EMAIL_EXISTS,
    });
  }

  const validationErrors = User.validateUserInput({ userName, fullName, email, password });
  if (validationErrors.length > 0) {
    throw new ApiError({
      status: HTTP_STATUS.BAD_REQUEST,
      errors: validationErrors,
    });
  }

  const user = await User.create({
    userName: normalizedUserName,
    fullName,
    email,
    password,
  });

  const accessToken = User.generateAccessToken(user);
  const refreshToken = User.generateRefreshToken(user);

  await User.updateRefreshToken(user._id, refreshToken);
  user.refreshToken = refreshToken;

  res
    .status(HTTP_STATUS.OK)
    .cookie('access_token', accessToken, cookieOptions)
    .cookie('refresh_token', refreshToken, cookieOptions)
    .json(
      new ApiResponse(
        HTTP_STATUS.OK,
        {
          accessToken,
          refreshToken,
          user,
        },
        RESPONSE_MESSAGES.USERS.SIGNED_UP
      )
    );
});

//2.Sign In
export const signInWithEmailOrUsername = asyncHandler(async (req: Request, res: Response) => {
  const { userNameOrEmail, password } = req.body;
  if (!userNameOrEmail || !password) {
    throw new ApiError({
      status: HTTP_STATUS.BAD_REQUEST,
      message: RESPONSE_MESSAGES.COMMON.REQUIRED_FIELDS,
    });
  }

  const user = await User.findByEmailOrUsername(userNameOrEmail, true);

  if (!user) {
    throw new ApiError({
      status: HTTP_STATUS.BAD_REQUEST,
      message: RESPONSE_MESSAGES.USERS.USER_NOT_EXISTS,
    });
  }

  const isCorrectPassword = await User.isPasswordCorrect(password, user.password);

  if (!isCorrectPassword) {
    throw new ApiError({
      status: HTTP_STATUS.UNAUTHORIZED,
      message: RESPONSE_MESSAGES.USERS.INVALID_PASSWORD,
    });
  }
  const accessToken = User.generateAccessToken(user);
  const refreshToken = User.generateRefreshToken(user);

  await User.updateRefreshToken(user._id, refreshToken);
  user.refreshToken = refreshToken;
  user.password = undefined;

  res
    .status(HTTP_STATUS.OK)
    .cookie('access_token', accessToken, cookieOptions)
    .cookie('refresh_token', refreshToken, cookieOptions)
    .json(
      new ApiResponse(
        HTTP_STATUS.OK,
        {
          accessToken,
          refreshToken,
          user,
        },
        RESPONSE_MESSAGES.USERS.SIGNED_IN
      )
    );
});

//Sign Out
export const signOutUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  if (req.user?._id) {
    await User.updateRefreshToken(req.user._id, '');
  }

  // Passport.js logout
  req.logout((err: any) => {
    if (err) {
      return next(
        new ApiError({
          status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
          message: 'Logout failed',
        })
      );
    }

    res
      .status(HTTP_STATUS.OK)
      .clearCookie('access_token', cookieOptions)
      .clearCookie('refresh_token', cookieOptions)
      .clearCookie('jwt', cookieOptions)
      .json(new ApiResponse(HTTP_STATUS.OK, '', RESPONSE_MESSAGES.USERS.SIGNED_OUT));
  });
});

// check user
export const isLoggedIn = asyncHandler(async (req: Request, res: Response) => {
  let access_token = req.cookies?.access_token;
  let refresh_token = req.cookies?.refresh_token;
  const { _id } = req.params;

  if (!_id) {
    return res
      .status(HTTP_STATUS.BAD_REQUEST)
      .json(new ApiResponse(HTTP_STATUS.BAD_REQUEST, '', 'User ID is required'));
  }
  if (access_token) {
    try {
      if (JWT_SECRET) {
        jwt.verify(access_token, JWT_SECRET);
      }
      return res
        .status(HTTP_STATUS.OK)
        .json(new ApiResponse(HTTP_STATUS.OK, access_token, RESPONSE_MESSAGES.USERS.VALID_TOKEN));
    } catch (error: any) {
      console.log('Access token verification error:', error.message);
    }
  }
  // If access token is not valid, check the refresh token
  if (refresh_token) {
    try {
      if (JWT_SECRET) {
        jwt.verify(refresh_token, JWT_SECRET);
      }
      const user = await User.findById(_id);
      if (!user) {
        return res
          .status(HTTP_STATUS.NOT_FOUND)
          .json(
            new ApiResponse(HTTP_STATUS.NOT_FOUND, '', RESPONSE_MESSAGES.USERS.USER_NOT_EXISTS)
          );
      }
      access_token = User.generateAccessToken(user);
      return res
        .status(HTTP_STATUS.OK)
        .cookie('access_token', access_token, cookieOptions)
        .json(new ApiResponse(HTTP_STATUS.OK, access_token, RESPONSE_MESSAGES.USERS.VALID_TOKEN));
    } catch (error: any) {
      console.log('Refresh token verification error:', error.message);
    }
  }

  // If neither token is valid, handle accordingly
  const user = await User.findById(_id);
  if (!user) {
    return res
      .status(HTTP_STATUS.NOT_FOUND)
      .json(new ApiResponse(HTTP_STATUS.NOT_FOUND, '', RESPONSE_MESSAGES.USERS.USER_NOT_EXISTS));
  }

  const { refreshToken } = user;

  if (!refreshToken) {
    return res
      .status(HTTP_STATUS.UNAUTHORIZED)
      .json(new ApiResponse(HTTP_STATUS.UNAUTHORIZED, '', RESPONSE_MESSAGES.USERS.INVALID_TOKEN));
  }

  try {
    if (JWT_SECRET) {
      jwt.verify(refreshToken, JWT_SECRET);
    }
    access_token = User.generateAccessToken(user);
    refresh_token = User.generateRefreshToken(user);

    await User.updateRefreshToken(user._id, refresh_token);
    return res
      .status(HTTP_STATUS.OK)
      .cookie('access_token', access_token, cookieOptions)
      .cookie('refresh_token', refresh_token, cookieOptions)
      .json(new ApiResponse(HTTP_STATUS.OK, access_token, RESPONSE_MESSAGES.USERS.VALID_TOKEN));
  } catch (error: any) {
    return res
      .status(HTTP_STATUS.UNAUTHORIZED)
      .json(
        new ApiResponse(
          HTTP_STATUS.UNAUTHORIZED,
          error.message,
          RESPONSE_MESSAGES.USERS.INVALID_TOKEN
        )
      );
  }
});
