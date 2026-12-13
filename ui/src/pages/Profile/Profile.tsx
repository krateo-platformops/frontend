import { Avatar, Card, Col, Descriptions, Row, Space, Typography } from 'antd'
import { useEffect, useState } from 'react'

import ScreenHeader from '../../components/ScreenHeader/ScreenHeader'
import { useTranslation } from '../../i18n'
import { displayGroups } from '../../utils/displayGroups'
import { initialsOf } from '../../utils/initialsOf'

import styles from './Profile.module.css'

type UserData = {
  user: {
    avatarURL: string
    displayName: string
    username: string
    email: string
  }
  groups: string[]
} | undefined

const Profile = () => {
  const { t } = useTranslation()
  const lsUserData = localStorage.getItem('K_user')
  const [userData, setUserData] = useState<UserData>(undefined)

  useEffect(() => {
    if (!lsUserData) {
      window.location.replace('/login')
    } else {
      setUserData(JSON.parse(lsUserData) as UserData)
    }
  }, [lsUserData])

  const groups = displayGroups(userData?.groups)
  const email = userData?.user.email
  // The same two letters the header's account menu shows for a person without a photo.
  const initials = initialsOf(userData?.user.displayName || userData?.user.username || '')

  // Content-only: the shell chrome comes from the Shell layout route (Profile is one of its child
  // routes). Not a nav-declared page, so no PageHeader CR carries its title (P25): the in-app twin
  // of it, ScreenHeader, does, and the page opens on its h1 like every other.
  return (
    <>
      <ScreenHeader title={t('app.auth.profile.title')} />
      <Card className={styles.card}>
        <Row>
          <Col className={styles.avatar} md={8} sm={24}>
            {/* A bare string, so antd scales the initials to fill the 200px circle. */}
            <Avatar size={200} src={userData?.user.avatarURL || undefined}>{initials}</Avatar>
          </Col>
          <Col md={16} sm={24}>
            <Space direction='vertical' size='large'>
              <div>
                <Typography.Text className={styles.fullname}>{userData?.user.displayName}</Typography.Text>
                {/* No address, no link: an empty <a> has no name for a screen reader. */}
                {email && <a className={styles.email} href={`mailto:${email}`}>{email}</a>}
              </div>

              <Descriptions column={1}>
                <Descriptions.Item label={t('app.auth.profile.username')}>
                  {userData?.user.username}
                </Descriptions.Item>
                {groups.length > 0 && (
                  <Descriptions.Item label={t('app.auth.profile.groups')}>
                    {groups.join(', ')}
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Space>
          </Col>
        </Row>
      </Card>
    </>
  )
}

export default Profile
